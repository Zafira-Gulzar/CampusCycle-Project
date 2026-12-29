"""
Build the FAISS vector index for the CampusCycle knowledge assistant.

Run from the project root:
    python backend/rag/build_index.py

This reads backend/rag/knowledge_base/*.md, splits the documents into chunks,
embeds them with the sentence-transformers model and saves the FAISS index
to backend/rag/index. Run it again whenever the knowledge base changes.
"""

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.rag.assistant import build_index  # noqa: E402


def main():
    chunk_count = build_index()
    print(f"FAISS index built with {chunk_count} chunks.")
    print("Saved to:", Path(__file__).resolve().parent / "index")


if __name__ == "__main__":
    main()
