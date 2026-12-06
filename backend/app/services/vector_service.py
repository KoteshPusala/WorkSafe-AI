import json
import math
import re
import hashlib
from typing import List, Dict, Any, Tuple
from functools import lru_cache
import numpy as np

# Common English stop words that should not artificially inflate keyword or dense scores
STOP_WORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but",
    "by", "can", "did", "do", "does", "doing", "don", "down", "during", "each", "few", "for",
    "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself",
    "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just",
    "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once",
    "only", "or", "other", "our", "ours", "ourselves", "out", "over", "own", "same", "she",
    "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them", "themselves",
    "then", "there", "these", "they", "this", "those", "through", "to", "too", "under", "until",
    "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom",
    "why", "with", "would", "you", "your", "yours", "yourself", "yourselves"
}

_WORD_RE = re.compile(r"\w+")
_CACHE_MAX_SIZE = 10000
_EMBEDDING_CACHE: Dict[str, List[float]] = {}


class VectorEmbeddingEngine:
    """
    High-performance semantic embedding & hybrid retrieval engine.
    Optimized with pre-tokenization, batch processing, and memory caching.
    """
    VECTOR_DIM = 256

    @classmethod
    def generate_embedding(cls, text: str) -> List[float]:
        # Hash lookup for instant cache hit
        h_key = hashlib.md5(text.encode("utf-8", errors="ignore")).hexdigest()
        if h_key in _EMBEDDING_CACHE:
            return _EMBEDDING_CACHE[h_key]

        vec = np.zeros(cls.VECTOR_DIM, dtype=np.float32)
        raw_tokens = _WORD_RE.findall(text.lower())
        tokens = [t for t in raw_tokens if t not in STOP_WORDS]
        if not tokens:
            tokens = raw_tokens
        if not tokens:
            return vec.tolist()

        dim = cls.VECTOR_DIM
        for token in tokens:
            h_word = hash(token) % dim
            vec[h_word] += 1.0

            l = len(token)
            if l >= 3:
                for i in range(l - 2):
                    sub = token[i:i+3]
                    h_sub = hash(sub) % dim
                    vec[h_sub] += 0.5

        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        result = [round(float(x), 5) for x in vec]
        if len(_EMBEDDING_CACHE) < _CACHE_MAX_SIZE:
            _EMBEDDING_CACHE[h_key] = result
        return result

    @classmethod
    def generate_embeddings_batch(cls, texts: List[str], batch_size: int = 64) -> List[List[float]]:
        """
        High-throughput batch embedding generation.
        Reuses cached embeddings and vectorizes batch operations.
        """
        results: List[List[float]] = [None] * len(texts)
        missing_indices = []

        # 1. Fill cache hits
        for i, text in enumerate(texts):
            h_key = hashlib.md5(text.encode("utf-8", errors="ignore")).hexdigest()
            if h_key in _EMBEDDING_CACHE:
                results[i] = _EMBEDDING_CACHE[h_key]
            else:
                missing_indices.append((i, text, h_key))

        # 2. Process uncached texts in batches
        dim = cls.VECTOR_DIM
        for batch_start in range(0, len(missing_indices), batch_size):
            batch = missing_indices[batch_start:batch_start + batch_size]
            for orig_idx, text, h_key in batch:
                vec = np.zeros(dim, dtype=np.float32)
                raw_tokens = _WORD_RE.findall(text.lower())
                tokens = [t for t in raw_tokens if t not in STOP_WORDS]
                if not tokens:
                    tokens = raw_tokens

                if tokens:
                    for token in tokens:
                        vec[hash(token) % dim] += 1.0
                        l = len(token)
                        if l >= 3:
                            for i in range(l - 2):
                                vec[hash(token[i:i+3]) % dim] += 0.5

                    norm = np.linalg.norm(vec)
                    if norm > 0:
                        vec = vec / norm

                emb_list = [round(float(x), 5) for x in vec]
                if len(_EMBEDDING_CACHE) < _CACHE_MAX_SIZE:
                    _EMBEDDING_CACHE[h_key] = emb_list
                results[orig_idx] = emb_list

        return results

    @classmethod
    def cosine_similarity(cls, vec1: List[float], vec2: List[float]) -> float:
        if not vec1 or not vec2:
            return 0.0
        v1 = np.array(vec1, dtype=np.float32)
        v2 = np.array(vec2, dtype=np.float32)
        dot = np.dot(v1, v2)
        norm1 = np.linalg.norm(v1)
        norm2 = np.linalg.norm(v2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return float(dot / (norm1 * norm2))

    @classmethod
    def keyword_score(cls, query: str, content: str) -> float:
        query_lower = query.lower()
        content_lower = content.lower()
        raw_query_terms = _WORD_RE.findall(query_lower)
        query_terms = [t for t in raw_query_terms if t not in STOP_WORDS]
        if not query_terms:
            query_terms = raw_query_terms
        if not query_terms:
            return 0.0

        content_words = _WORD_RE.findall(content_lower)
        content_terms_set = set(content_words)

        matched_terms = [t for t in query_terms if t in content_terms_set]
        coverage = len(matched_terms) / len(query_terms)

        # Term frequency weighting
        tf_count = sum(content_words.count(t) for t in matched_terms)
        tf_boost = min(0.25, tf_count * 0.04)

        # Exact multi-word phrase bonus
        clean_q = " ".join(query_terms)
        phrase_bonus = 0.35 if (len(query_terms) >= 2 and clean_q in content_lower) else 0.0

        # Strict penalty if coverage is poor (< 40% of key query terms present)
        if coverage < 0.40:
            coverage = coverage * 0.4

        final_kw = (coverage * 0.65) + tf_boost + phrase_bonus
        return min(1.0, round(final_kw, 4))
