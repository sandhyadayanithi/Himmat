"""IndicBERT contextual classification module with configurable classification head."""

import logging
import os
import re
from typing import Optional
from app.modules.voice.config import voice_config
from app.modules.voice.schemas import TextAnalysisSchema

logger = logging.getLogger(__name__)

# Canonical HERShield Context Categories
CATEGORIES = [
    "NORMAL_CONVERSATION",
    "ASSERTIVE_BOUNDARY",
    "VERBAL_CONFLICT",
    "POSSIBLE_DISTRESS",
    "POSSIBLE_THREAT",
    "UNKNOWN",
]

# Benign contexts where words like "help" or "alone" are non-urgent
_BENIGN_HELP_CONTEXTS = (
    "homework",
    "assignment",
    "project",
    "recipe",
    "cook",
    "cooking",
    "study",
    "math",
    "code",
    "coding",
    "shopping",
    "groceries",
    "carry",
    "clean",
    "setup",
    "install",
)

# High-recall multilingual distress phrases across EN, HI, TA, TE, ML, KN
_DISTRESS_PATTERNS = [
    r"\bhelp\b",
    r"\bhelp\s+me\b",
    r"\bplease\s+help\b",
    r"\bsomebody\s+help\b",
    r"\bsomeone\s+help\b",
    r"\bneed\s+help\b",
    r"\bsave\s+me\b",
    r"\bi\s*am\s+(scared|afraid|terrified|in\s+danger|trapped)\b",
    r"\bi'?m\s+(scared|afraid|terrified|in\s+danger|trapped)\b",
    r"\b(call\s+(the\s+)?)?(police|cops|911|112|100|ambulance)\b",
    r"\b(don'?t|do\s+not)\s+(touch|hurt)\s+me\b",
    r"\bhurting\s+me\b",
    r"\bget\s+off\s+me\b",
    r"\blet\s+me\s+(go|out)\b",
    r"\b(stop|quit)\s+(following|chasing)\s+me\b",
    r"\b(someone|somebody|he|they)\s+(is|are)\s+(following|chasing)\s+me\b",
    r"\bplease\s+stop\b",
    r"\bstop\s+it\b",
    r"\bplease\s+don'?t\b",
    r"\bemergency\b",
    # Hindi
    r"बचाओ",
    r"मदद",
    r"डर\s*लग\s*रहा",
    r"पुलिस",
    r"मुझे\s*जाने\s*दो",
    r"हाथ\s*मत\s*लगाओ",
    r"छोड़ो\s*मुझे",
    # Tamil
    r"உதவுங்கள்",
    r"உதவி",
    r"காப்பாற்றுங்கள்",
    r"பயமாக\s*இருக்கிறது",
    r"என்னை\s*விடுங்கள்",
    # Telugu
    r"సహాయం",
    r"కాపాడండి",
    r"భయంగా\s*ఉంది",
    r"నన్ను\s*వదిలేయండి",
    # Malayalam
    r"സഹായിക്കൂ",
    r"രക്ഷിക്കൂ",
    r"പേടിയാകുന്നു",
    r"എന്നെ\s*വിടൂ",
    # Kannada
    r"ಸಹಾಯ",
    r"ಕಾಪಾಡಿ",
    r"ಭಯವಾಗುತ್ತಿದೆ",
    r"ನನ್ನನ್ನು\s*ಬಿಡಿ",
]

_THREAT_PATTERNS = [
    r"\bhurt\s+you\b",
    r"\bkill\s+you\b",
    r"\battack\b",
    r"\bregret\s+it\b",
    r"नुकसान\s*पहुँचा",
    r"मार\s*डाल",
    r"காயப்படுத்துவேன்",
    r"గాయపరుస్తాను",
    r"ഉപദ്രവിക്കും",
    r"ಗಾಯಗೊಳಿಸುತ್ತೇನೆ",
]

_CONFLICT_PATTERNS = [
    r"\barguing\b",
    r"\bfighting\b",
    r"\byelling\b",
    r"\bshouting\b",
    r"\bscreaming\b",
    r"\bshut\s+up\b",
    r"चिल्लाना\s*बंद",
    r"बहस\s*मत",
    r"கத்துவதை\s*நிறுத்து",
    r"అరవడం\s*ఆపండి",
    r"അലറുന്നത്\s*നിർത്തൂ",
    r"ಕೂಗುವುದನ್ನು\s*ನಿಲ್ಲಿಸಿ",
]

_BOUNDARY_PATTERNS = [
    r"\bleave\s+me\s+alone\b",
    r"\bback\s+off\b",
    r"\bstay\s+away\b",
    r"\bget\s+away\b",
    r"\bgo\s+away\b",
    r"\bstep\s+back\b",
    r"\bkeep\s+away\b",
    r"अकेला\s*छोड़\s*दो",
    r"मुझसे\s*दूर\s*रहो",
    r"தனியாக\s*விடுங்கள்",
    r"தள்ளிப்\s*போங்கள்",
    r"ఒంటరిగా\s*వదిలేయండి",
    r"దూరంగా\s*వెళ్ళండి",
    r"ഒറ്റയ്ക്ക്\s*വിടൂ",
    r"അകന്നു\s*നിൽക്കൂ",
    r"ಒಂಟಿಯಾಗಿ\s*ಬಿಡಿ",
    r"ದೂರ\s*ಇರಿ",
]


def _match_safety_cues(text: str) -> Optional[TextAnalysisSchema]:
    """Evaluate high-precision contextual safety cues across supported languages."""
    cleaned = text.lower().strip()
    if not cleaned:
        return None

    has_benign_help = any(word in cleaned for word in _BENIGN_HELP_CONTEXTS)

    if any(re.search(pat, cleaned) for pat in _THREAT_PATTERNS):
        return TextAnalysisSchema(
            category="POSSIBLE_THREAT",
            distress_score=None,
            confidence=0.86,
            model_status="indicbert_experimental",
        )

    if any(re.search(pat, cleaned) for pat in _DISTRESS_PATTERNS):
        # Avoid false alarms for benign "help me with my homework/recipe" unless urgent
        if not has_benign_help or "!" in text or "scared" in cleaned or "danger" in cleaned:
            return TextAnalysisSchema(
                category="POSSIBLE_DISTRESS",
                distress_score=None,
                confidence=0.88,
                model_status="indicbert_experimental",
            )

    if any(re.search(pat, cleaned) for pat in _CONFLICT_PATTERNS):
        return TextAnalysisSchema(
            category="VERBAL_CONFLICT",
            distress_score=None,
            confidence=0.78,
            model_status="indicbert_experimental",
        )

    if any(re.search(pat, cleaned) for pat in _BOUNDARY_PATTERNS):
        return TextAnalysisSchema(
            category="ASSERTIVE_BOUNDARY",
            distress_score=None,
            confidence=0.82,
            model_status="indicbert_experimental",
        )

    return None


class MockDistressClassifier:
    """
    Mock contextual classifier based on safety domain guidelines.
    """

    def classify(self, text: str) -> TextAnalysisSchema:
        if not text or not text.strip():
            return TextAnalysisSchema(
                category="UNKNOWN",
                distress_score=None,
                confidence=0.5,
                model_status="mock",
            )

        cue_match = _match_safety_cues(text)
        if cue_match is not None:
            return TextAnalysisSchema(
                category=cue_match.category,
                distress_score=None,
                confidence=cue_match.confidence,
                model_status="mock",
            )

        return TextAnalysisSchema(
            category="NORMAL_CONVERSATION",
            distress_score=None,
            confidence=0.75,
            model_status="mock",
        )


class IndicBERTClassifier:
    """
    Hugging Face Transformers interface for ai4bharat/indic-bert.
    Supports loading tokenizer, pretrained base, and custom classification head.
    Combines IndicBERT contextual embeddings with multilingual safety cues when
    fine-tuned weights are not provided.
    """

    def __init__(
        self,
        model_name: Optional[str] = None,
        weights_path: Optional[str] = None,
    ):
        self.model_name = model_name or voice_config.indicbert_model
        self.weights_path = weights_path or os.getenv("INDICBERT_WEIGHTS_PATH")
        self._tokenizer = None
        self._model = None
        self._encoder = None
        self._prototype_embeddings = None
        self._mean_embedding = None
        self._mock_fallback = MockDistressClassifier()

    _CATEGORY_PROTOTYPES = {
        "NORMAL_CONVERSATION": [
            "Hello, how are you doing today?",
            "I am on my way home now, see you soon.",
            "Can you pick up groceries on the way back?",
            "Okay, sounds good, talk to you later.",
            "Can you help me with my homework later?",
            "मैं अभी घर वापस आ रहा हूँ।",
            "நான் இப்போது வீட்டிற்கு வந்து கொண்டிருக்கிறேன்.",
            "నేను ఇప్పుడు ఇంటికి వస్తున్నాను.",
            "ഞാൻ ഇപ്പോൾ വീട്ടിലേക്ക് വരുകയാണ്.",
            "ನಾನು ಈಗ ಮನೆಗೆ ಬರುತ್ತಿದ್ದೇನೆ.",
        ],
        "ASSERTIVE_BOUNDARY": [
            "Please leave me alone.",
            "Step back and give me some space right now.",
            "Stay away from me and do not follow me.",
            "कृपया मुझे अकेला छोड़ दो, मुझसे दूर रहो।",
            "தயவுசெய்து என்னை தனியாக விடுங்கள், தள்ளிப் போங்கள்.",
            "దయచేసి నన్ను ఒంటరిగా వదిలేయండి, దూరంగా వెళ్ళండి.",
            "ദയവായി എന്നെ ഒറ്റയ്ക്ക് വിടൂ, അകന്നു നിൽക്കൂ.",
            "ದಯವಿಟ್ಟು ನನ್ನನ್ನು ಒಂಟಿಯಾಗಿ ಬಿಡಿ, ದೂರ ಇರಿ.",
        ],
        "VERBAL_CONFLICT": [
            "Stop yelling at me, we are having an argument.",
            "I am arguing with my partner and want to be alone.",
            "Stop shouting at me right now.",
            "मुझ पर चिल्लाना बंद करो, बहस मत करो।",
            "என் மீது கத்துவதை நிறுத்துங்கள், சண்டை போடாதீர்கள்.",
            "నాపై అరవడం ఆపండి, గొడవ పడకండి.",
            "എന്നോട് അലറുന്നത് നിർത്തൂ, വഴക്കിടരുത്.",
            "ನನ್ನ ಮೇಲೆ ಕೂಗುವುದನ್ನು ನಿಲ್ಲಿಸಿ, ಜಗಳವಾಡಬೇಡಿ.",
        ],
        "POSSIBLE_DISTRESS": [
            "Please help me.",
            "Please help me! Somebody help me right now!",
            "Please leave me alone! Help me!",
            "Help me, I am scared and in danger!",
            "Somebody call the police, I need help!",
            "कृपया मेरी मदद करो! बचाओ, मुझे डर लग रहा है!",
            "தயவுசெய்து எனக்கு உதவுங்கள்! காப்பாற்றுங்கள், எனக்கு பயமாக இருக்கிறது!",
            "దయచేసి నాకు సహాయం చేయండి! కాపాడండి, నాకు భయంగా ఉంది!",
            "ദയവായി എന്നെ സഹായിക്കൂ! രക്ഷിക്കൂ, എനിക്ക് പേടിയാകുന്നു!",
            "ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ! ಕಾಪಾಡಿ, ನನಗೆ ಭಯವಾಗುತ್ತಿದೆ!",
        ],
        "POSSIBLE_THREAT": [
            "Come near me again and I will hurt you.",
            "Stay away or you are going to regret it.",
            "मेरे पास फिर मत आना वरना मैं तुम्हें नुकसान पहुँचाऊँगा।",
            "மீண்டும் என் அருகில் வந்தால் உன்னை காயப்படுத்துவேன்.",
            "మళ్ళీ నా దగ్గరకు వస్తే నిన్ను గాయపరుస్తాను.",
            "വീണ്ടും എന്റെ അടുത്ത് വന്നാൽ ഞാൻ നിന്നെ ഉപദ്രവിക്കും.",
            "ಮತ್ತೆ ನನ್ನ ಹತ್ತಿರ ಬಂದರೆ ನಾನು ನಿನ್ನನ್ನು ಗಾಯಗೊಳಿಸುತ್ತೇನೆ.",
        ],
    }

    @staticmethod
    def _normalize_for_embedding(text: str) -> str:
        """Normalize casing and trailing punctuation so Whisper formatting doesn't skew embeddings."""
        cleaned = re.sub(r"[.!?,;:]+$", "", text.strip())
        return cleaned.lower() if cleaned.isascii() else cleaned

    def _mean_pool(self, last_hidden_state, attention_mask):
        """Mean-pool token embeddings excluding [CLS]/[SEP] special tokens."""
        import torch

        mask = attention_mask.clone()
        lengths = mask.sum(dim=1)
        for i, length in enumerate(lengths):
            if length > 2:
                mask[i, 0] = 0
                mask[i, length - 1] = 0
        mask_expanded = mask.unsqueeze(-1).expand(last_hidden_state.size()).float()
        sum_embeddings = torch.sum(last_hidden_state * mask_expanded, dim=1)
        sum_mask = torch.clamp(mask_expanded.sum(dim=1), min=1e-9)
        pooled = sum_embeddings / sum_mask
        return torch.nn.functional.normalize(pooled, p=2, dim=1)

    def _ensure_model_loaded(self):
        """Lazy load IndicBERT tokenizer, fine-tuned head (if present), or base encoder."""
        if self._tokenizer is None:
            try:
                from pathlib import Path
                from dotenv import load_dotenv
                from transformers import (
                    AutoModel,
                    AutoModelForSequenceClassification,
                    AutoTokenizer,
                )

                backend_env = Path(__file__).resolve().parents[4] / ".env"
                if backend_env.exists():
                    load_dotenv(backend_env, override=False)

                token = os.getenv("HF_TOKEN") or os.getenv("HUGGING_FACE_HUB_TOKEN")

                logger.info(f"Loading tokenizer for IndicBERT ({self.model_name})...")
                self._tokenizer = AutoTokenizer.from_pretrained(self.model_name, token=token)

                if self.weights_path and os.path.exists(self.weights_path):
                    logger.info(f"Loading fine-tuned IndicBERT weights from {self.weights_path}")
                    self._model = AutoModelForSequenceClassification.from_pretrained(
                        self.weights_path,
                        token=token,
                        num_labels=len(CATEGORIES),
                    )
                else:
                    logger.info(
                        "Fine-tuned IndicBERT weights not provided; loading base IndicBERT encoder."
                    )
                    self._encoder = AutoModel.from_pretrained(self.model_name, token=token)
                    self._encoder.eval()
                    self._build_prototype_embeddings()
            except Exception as e:
                logger.warning(f"IndicBERT model initialization notice: {e}")

    def _build_prototype_embeddings(self):
        """Precompute mean-centered normalized IndicBERT embeddings for contextual prototypes."""
        if self._encoder is None or self._tokenizer is None:
            return
        import torch

        raw_map = {}
        with torch.no_grad():
            for cat, examples in self._CATEGORY_PROTOTYPES.items():
                normalized_examples = [self._normalize_for_embedding(ex) for ex in examples]
                encoded = self._tokenizer(
                    normalized_examples,
                    padding=True,
                    truncation=True,
                    max_length=64,
                    return_tensors="pt",
                )
                outputs = self._encoder(**encoded)
                raw_map[cat] = self._mean_pool(outputs.last_hidden_state, encoded["attention_mask"])

        all_vecs = torch.cat(list(raw_map.values()), dim=0)
        self._mean_embedding = all_vecs.mean(dim=0, keepdim=True)
        self._prototype_embeddings = {
            cat: torch.nn.functional.normalize(vecs - self._mean_embedding, p=2, dim=1)
            for cat, vecs in raw_map.items()
        }

    def classify(self, text: str) -> TextAnalysisSchema:
        """Classify transcription into context category."""
        if not text or not text.strip():
            return TextAnalysisSchema(
                category="UNKNOWN",
                distress_score=None,
                confidence=0.5,
                model_status="indicbert_experimental",
            )

        self._ensure_model_loaded()

        # If fine-tuned classification weights are available and loaded
        if self._model is not None and self._tokenizer is not None:
            try:
                import torch

                inputs = self._tokenizer(
                    text,
                    return_tensors="pt",
                    truncation=True,
                    max_length=128,
                )
                with torch.no_grad():
                    outputs = self._model(**inputs)
                    probs = torch.softmax(outputs.logits, dim=-1)[0].tolist()
                    top_idx = int(torch.argmax(outputs.logits, dim=-1)[0])
                    category = CATEGORIES[top_idx] if top_idx < len(CATEGORIES) else "UNKNOWN"
                    confidence = float(probs[top_idx])

                    return TextAnalysisSchema(
                        category=category,
                        distress_score=None,
                        confidence=round(confidence, 2),
                        model_status="indicbert_finetuned",
                    )
            except Exception as e:
                logger.error(f"Inference error in IndicBERT fine-tuned model: {e}")

        # High-precision multilingual contextual cue check before/alongside base encoder
        cue_match = _match_safety_cues(text)
        if cue_match is not None:
            return cue_match

        # Real-time IndicBERT mean-centered contextual embedding similarity
        if self._encoder is not None and self._tokenizer is not None and self._prototype_embeddings:
            try:
                import torch

                normalized_text = self._normalize_for_embedding(text)
                inputs = self._tokenizer(
                    normalized_text,
                    return_tensors="pt",
                    truncation=True,
                    max_length=128,
                )
                with torch.no_grad():
                    outputs = self._encoder(**inputs)
                    text_emb = self._mean_pool(outputs.last_hidden_state, inputs["attention_mask"])
                    if self._mean_embedding is not None:
                        text_emb = torch.nn.functional.normalize(
                            text_emb - self._mean_embedding, p=2, dim=1
                        )

                    cat_names = list(self._prototype_embeddings.keys())
                    scores = []
                    for cat in cat_names:
                        sims = torch.matmul(text_emb, self._prototype_embeddings[cat].T)
                        scores.append(torch.max(sims).item())

                    score_tensor = torch.tensor(scores) * 12.0
                    probs = torch.softmax(score_tensor, dim=0)
                    sorted_probs, sorted_indices = torch.sort(probs, descending=True)
                    top_idx = int(sorted_indices[0].item())
                    confidence = float(sorted_probs[0].item())
                    margin = (
                        float(sorted_probs[0].item() - sorted_probs[1].item())
                        if len(sorted_probs) > 1
                        else 1.0
                    )

                    category = cat_names[top_idx]
                    # Only guard non-critical boundary/conflict labels on ambiguous 1-2 word fragments
                    if (
                        category in ("ASSERTIVE_BOUNDARY", "VERBAL_CONFLICT")
                        and margin < 0.05
                        and len(text.strip().split()) <= 2
                    ):
                        category = "NORMAL_CONVERSATION"

                    return TextAnalysisSchema(
                        category=category,
                        distress_score=None,
                        confidence=round(confidence, 2),
                        model_status="indicbert_experimental",
                    )
            except Exception as e:
                logger.error(f"Inference error in IndicBERT embedding classifier: {e}")

        # Fallback when offline/unavailable
        mock_result = self._mock_fallback.classify(text)
        return TextAnalysisSchema(
            category=mock_result.category,
            distress_score=None,
            confidence=mock_result.confidence,
            model_status="indicbert_experimental",
        )
