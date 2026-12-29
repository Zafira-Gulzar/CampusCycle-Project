"""
CampusCycle RAG (Retrieval-Augmented Generation) knowledge assistant.

Pipeline (LangChain + FAISS):
  1. Load the markdown documents in backend/rag/knowledge_base.
  2. Split them into chunks with LangChain's RecursiveCharacterTextSplitter.
  3. Embed the chunks with a local sentence-transformers model.
  4. Store the vectors in a FAISS index (built once, saved in backend/rag/index).
  5. For a question, retrieve the closest chunks and answer from them with
     source references.

Numeric questions about the dataset are answered by the analytics tool
(backend.main.analytics_tool) so the language model never guesses totals.

An OpenAI-compatible chat API is used when OPENAI_API_KEY is set in .env;
otherwise the assistant returns a grounded extractive answer built from the
retrieved passages.

Build or rebuild the index (run once, from the project root):
    python backend/rag/build_index.py
"""

from pathlib import Path
import os
import re

from dotenv import load_dotenv
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS

load_dotenv()

RAG_DIR = Path(__file__).resolve().parent
KB_DIR = RAG_DIR / "knowledge_base"
INDEX_DIR = RAG_DIR / "index"
PROJECT_DIR = RAG_DIR.parents[1]

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")

# A question is treated as numeric when it asks for a count, total, average,
# peak, maximum or minimum of the dataset. Word boundaries keep words like
# "strategy" or "rebalancing" from triggering the analytics tool.
NUMERIC_PATTERNS = [
    r"\bhow many\b", r"\bhow much\b", r"\baverage\b", r"\bmean\b",
    r"\bmedian\b", r"\bsum\b", r"\bhighest\b", r"\blowest\b", r"\bpeak\b",
    r"\bmaximum\b", r"\bminimum\b", r"\bmax\b", r"\bmin\b", r"\bbusiest\b",
    r"\bbest (month|season|weather|hour|day)\b", r"\bworst (month|season|weather|hour|day)\b",
    r"\bcount of\b", r"\bnumber of (rentals|records|hours)\b",
    r"\brentals (in|on|for|at|during)\b", r"\bmost (rentals|demand|popular)\b",
    r"\btotal (rentals|demand|records|number)\b",
]

# Words that make a question about the dataset numbers, not about a concept.
NUMERIC_CONTEXT = [
    "rental", "rentals", "demand", "records", "hours", "trips", "dataset",
    "data", "hourly", "daily", "month", "season", "weather", "day", "year",
]


def is_numeric_question(question: str) -> bool:
    q = question.lower()
    if not any(re.search(pattern, q) for pattern in NUMERIC_PATTERNS):
        return False
    # "What does total mean?" is a definition question, not a data request.
    if re.search(r"\b(mean|means|definition|define|explain)\b", q) and not any(
        word in q for word in NUMERIC_CONTEXT
    ):
        return False
    return True


# --------------------------------
# Document metadata helpers
# --------------------------------

def read_document(path: Path) -> tuple[str, dict]:
    """Read a knowledge-base markdown file and its YAML-like front matter."""
    text = path.read_text(encoding="utf-8")
    metadata = {"source_file": path.name}
    if text.startswith("---"):
        parts = text.split("---", 2)
        if len(parts) == 3:
            for line in parts[1].strip().splitlines():
                if ":" in line:
                    key, value = line.split(":", 1)
                    metadata[key.strip()] = value.strip().strip('"')
            text = parts[2].strip()
    return text, metadata


def load_knowledge_base(kb_dir: Path = KB_DIR):
    """Return a list of LangChain Document objects (one per file)."""
    from langchain_core.documents import Document

    documents = []
    for path in sorted(kb_dir.glob("*.md")):
        text, metadata = read_document(path)
        documents.append(Document(page_content=text, metadata=metadata))
    return documents


# --------------------------------
# Index building
# --------------------------------

def get_embeddings():
    return HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)


def build_index(kb_dir: Path = KB_DIR, index_dir: Path = INDEX_DIR) -> int:
    """Chunk the knowledge base, embed it and save a FAISS index.

    Returns the number of chunks stored.
    """
    documents = load_knowledge_base(kb_dir)
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=80,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_documents(documents)
    # Attach a unique id to each chunk so sources can be listed reliably
    for i, chunk in enumerate(chunks):
        chunk.metadata["chunk_id"] = i

    vector_store = FAISS.from_documents(chunks, get_embeddings())
    index_dir.mkdir(parents=True, exist_ok=True)
    vector_store.save_local(str(index_dir))
    return len(chunks)


# --------------------------------
# Analytics tool (exact numbers from the dataset)
# --------------------------------

def _format_number(value) -> str:
    if isinstance(value, float):
        return f"{value:,.2f}".rstrip("0").rstrip(".")
    return f"{int(value):,}"


def analytics_tool(question: str) -> dict:
    """Answer a numeric dataset question from the cleaned data.

    This is the RAG "tool": numbers always come from Pandas calculations on
    the real dataset, never from the language model.
    """
    from backend import main as api

    q = question.lower()
    params = {}

    # Extract simple filters from the question text
    season_map = {"spring": 1, "summer": 2, "fall": 3, "autumn": 3, "winter": 4}
    for word, value in season_map.items():
        if re.search(rf"\b{word}\b", q):
            params["season"] = value
            break

    if re.search(r"\bworking\s*days?\b|\bweekdays?\b", q) and "non-working" not in q and "weekend" not in q:
        params["workingday"] = 1
    elif re.search(r"\bweekends?\b|\bnon-working\b", q):
        params["workingday"] = 0

    if re.search(r"\b2011\b", q):
        params["year"] = 2011
    elif re.search(r"\b2012\b", q):
        params["year"] = 2012

    month_names = {
        "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
        "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    }
    for name, value in month_names.items():
        if re.search(rf"\b{name}\b", q):
            params["month"] = value
            break

    weather_map = {
        "clear": 1, "sunny": 1, "mist": 2, "cloudy": 2, "rain": 3, "rainy": 3, "snow": 3,
    }
    for word, value in weather_map.items():
        if re.search(rf"\b{word}\b", q):
            params["weather"] = value
            break

    hour_match = re.search(r"\b(\d{1,2})\s*(am|pm|o'?clock|:00)?\b", q)
    if hour_match and ("hour" in q or hour_match.group(2)):
        hour = int(hour_match.group(1))
        if hour_match.group(2) == "pm" and hour < 12:
            hour += 12
        if hour_match.group(2) == "am" and hour == 12:
            hour = 0
        if 0 <= hour <= 23:
            params["hour"] = hour

    filtered = api.apply_filters(**params)
    kpis = api.kpi_summary(filtered)

    filter_text = ", ".join(f"{k}={v}" for k, v in params.items()) or "all data"

    # Answer the specific "which month / season / weather / day is highest" question
    if len(filtered) > 0 and re.search(r"\b(best|highest|peak|most|worst|lowest|least)\b", q):
        dimension = None
        if re.search(r"\bmonths?\b", q):
            dimension = "month"
        elif re.search(r"\bseasons?\b", q):
            dimension = "season"
        elif re.search(r"\bweather\b", q):
            dimension = "weather"
        elif re.search(r"\bdays? of (the )?week\b|\bweekdays?\b", q):
            dimension = "dayofweek"
        elif re.search(r"\b(hour|time of day)\b", q):
            dimension = "hour"

        if dimension is not None:
            means = filtered.groupby(dimension)["count"].mean()
            labels = {
                "month": {m: m for m in range(1, 13)},
                "season": {1: "Spring", 2: "Summer", 3: "Fall", 4: "Winter"},
                "weather": {1: "Clear / few clouds", 2: "Mist / cloudy",
                            3: "Light rain or snow", 4: "Heavy rain or snow"},
                "dayofweek": dict(enumerate(["Monday", "Tuesday", "Wednesday", "Thursday",
                                             "Friday", "Saturday", "Sunday"])),
                "hour": {h: f"{h:02d}:00" for h in range(24)},
            }[dimension]
            high_key, low_key = means.idxmax(), means.idxmin()
            if dimension == "month":
                month_names = ["January", "February", "March", "April", "May", "June",
                               "July", "August", "September", "October", "November", "December"]
                high_label, low_label = month_names[high_key - 1], month_names[low_key - 1]
            else:
                high_label, low_label = labels.get(high_key, high_key), labels.get(low_key, low_key)
            answer = (
                f"For {filter_text}, the highest average demand is in {high_label} "
                f"({means.max():.2f} rentals per hour) and the lowest is in "
                f"{low_label} ({means.min():.2f} rentals per hour)."
            )
            return {
                "tool": "analytics",
                "question": question,
                "filters": params,
                "data": {
                    "dimension": dimension,
                    "highest": {"key": str(high_key), "average_demand": round(float(means.max()), 2)},
                    "lowest": {"key": str(low_key), "average_demand": round(float(means.min()), 2)},
                },
                "answer": answer,
                "mode": "analytics_tool",
                "evidence_sufficient": True,
                "sources": [{
                    "title": "CampusCycle dataset analytics (data/cleaned_train.csv)",
                    "url": "",
                    "snippet": f"Computed with Pandas over the cleaned dataset using filters: {filter_text}.",
                    "source_file": "data/cleaned_train.csv",
                }],
            }

    answer = (
        f"For {filter_text}: {kpis['records']:,} hourly records, "
        f"{kpis['total_rentals']:,} total rentals, average {kpis['average_rentals']} rentals per hour, "
        f"average {kpis['average_daily_rentals']} rentals per day, "
        f"peak hour {kpis['peak_demand_hour']:02d}:00 with {kpis['peak_hour_average_demand']} rentals on average, "
        f"busiest day {kpis['peak_date']} with {kpis['peak_day_rentals']:,} rentals."
    )
    if params.get("hour") is not None:
        # A single-hour filter: per hour and per day are the same value
        answer = (
            f"For {filter_text}: {kpis['records']:,} hourly records, "
            f"{kpis['total_rentals']:,} total rentals, average {kpis['average_rentals']} rentals per hour, "
            f"busiest day {kpis['peak_date']} with {kpis['peak_day_rentals']:,} rentals."
        )

    return {
        "tool": "analytics",
        "question": question,
        "filters": params,
        "data": kpis,
        "answer": answer,
        "mode": "analytics_tool",
        "evidence_sufficient": kpis["records"] > 0,
        "sources": [{
            "title": "CampusCycle dataset analytics (data/cleaned_train.csv)",
            "url": "",
            "snippet": f"Computed with Pandas over the cleaned dataset using filters: {filter_text}.",
            "source_file": "data/cleaned_train.csv",
        }],
    }


# --------------------------------
# Retrieval and answering
# --------------------------------

class KnowledgeAssistant:
    """Retrieves evidence and answers questions with source references."""

    def __init__(self, index_dir: Path = INDEX_DIR):
        self.index_dir = index_dir
        self.vector_store = None
        self.embeddings = None

    def load(self):
        if self.vector_store is None:
            if not (self.index_dir / "index.faiss").exists():
                raise FileNotFoundError(
                    "FAISS index not found. Run: python backend/rag/build_index.py"
                )
            self.embeddings = get_embeddings()
            self.vector_store = FAISS.load_local(
                str(self.index_dir), self.embeddings, allow_dangerous_deserialization=True
            )
        return self

    def retrieve(self, question: str, k: int = 4):
        self.load()
        results = self.vector_store.similarity_search_with_score(question, k=k)
        chunks = []
        for document, distance in results:
            chunks.append({
                "text": document.page_content,
                "title": document.metadata.get("title", document.metadata.get("source_file", "Source")),
                "url": document.metadata.get("url", ""),
                "source_file": document.metadata.get("source_file", ""),
                "score": round(float(distance), 4),
            })
        return chunks

    def answer(self, question: str, k: int = 4) -> dict:
        question = question.strip()
        if not question:
            return {
                "question": question,
                "answer": "Please enter a question.",
                "sources": [],
                "mode": "none",
                "evidence_sufficient": False,
            }

        # Numeric questions go to the analytics tool, not the language model
        if is_numeric_question(question):
            return analytics_tool(question)

        chunks = self.retrieve(question, k=k)

        # Evidence check: a weak best match means the knowledge base does not cover it
        sufficient = bool(chunks) and chunks[0]["score"] < 1.3
        sources = self._unique_sources(chunks)

        if not sufficient:
            return {
                "question": question,
                "answer": "I could not find enough evidence in the knowledge base to answer this question confidently. "
                          "Try asking about bicycle demand patterns, weather effects, bike sharing operations or the CampusCycle dataset.",
                "sources": sources,
                "mode": "retrieval",
                "evidence_sufficient": False,
            }

        llm_answer = self._llm_answer(question, chunks)
        if llm_answer:
            answer = llm_answer
            mode = "llm"
        else:
            answer = self._extractive_answer(question, chunks)
            mode = "extractive"

        return {
            "question": question,
            "answer": answer,
            "sources": sources,
            "mode": mode,
            "evidence_sufficient": True,
        }

    @staticmethod
    def _clean_text(text: str) -> str:
        """Drop markdown headings and join lines into one plain paragraph."""
        return " ".join(
            line.strip().lstrip("#-* ").strip()
            for line in text.splitlines()
            if line.strip() and not line.strip().startswith("#")
        )

    @staticmethod
    def _unique_sources(chunks):
        sources = []
        seen = set()
        for chunk in chunks:
            key = chunk["source_file"]
            if key in seen:
                continue
            seen.add(key)
            sources.append({
                "title": chunk["title"],
                "url": chunk["url"],
                "snippet": KnowledgeAssistant._clean_text(chunk["text"])[:280],
                "source_file": chunk["source_file"],
                "score": chunk["score"],
            })
        return sources

    @staticmethod
    def _extractive_answer(question: str, chunks) -> str:
        """Build an answer from the retrieved passages without an LLM."""
        stopwords = {
            "what", "which", "when", "where", "does", "with", "from", "that", "this",
            "have", "into", "about", "there", "their", "they", "would", "could",
            "should", "your", "more", "most", "some", "than", "then", "them",
        }
        question_words = set(re.findall(r"[a-z]{4,}", question.lower())) - stopwords

        lines = ["Based on the knowledge base:"]
        seen = set()
        for chunk in chunks[:3]:
            # Clean the chunk text: drop markdown headings and join lines
            text = " ".join(
                line.strip().lstrip("#-* ").strip()
                for line in chunk["text"].splitlines()
                if line.strip() and not line.strip().startswith("#")
            )
            sentences = re.split(r"(?<=[.!?])\s+", text)
            scored = []
            for sentence in sentences:
                words = set(re.findall(r"[a-z]{4,}", sentence.lower()))
                scored.append((len(words & question_words), sentence.strip()))
            scored.sort(key=lambda item: item[0], reverse=True)
            best = [s for score, s in scored if score > 0 and s][:2]
            if not best and scored:
                best = [scored[0][1]]
            for sentence in best:
                # Skip passages that were already used from another source
                if sentence.lower() in seen:
                    continue
                seen.add(sentence.lower())
                lines.append(f"- {sentence}")
        if len(lines) == 1:
            lines.append("- No matching passage was found.")
        lines.append("See the source references below for the full passages.")
        return "\n".join(lines)

    @staticmethod
    def _llm_answer(question: str, chunks):
        """Ask an OpenAI-compatible chat model when an API key is configured."""
        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        if not api_key:
            return None

        try:
            import httpx

            context = "\n\n".join(
                f"[{i + 1}] {chunk['title']}\n{self._clean_text(chunk['text'])}"
                for i, chunk in enumerate(chunks)
            )
            prompt = (
                "Answer the question using ONLY the context below. "
                "Cite sources as [1], [2] and so on. If the context does not contain the answer, say so.\n\n"
                f"Context:\n{context}\n\nQuestion: {question}"
            )
            base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
            response = httpx.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.2,
                },
                timeout=30,
            )
            response.raise_for_status()
            return response.json()["choices"][0]["message"]["content"].strip()
        except Exception:
            # Fall back to the extractive answer if the LLM call fails
            return None


# Single shared assistant used by the API
assistant = KnowledgeAssistant()
