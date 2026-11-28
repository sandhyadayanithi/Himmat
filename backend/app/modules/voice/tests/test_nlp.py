"""Tests for NLP Contextual Classifier."""

from app.modules.voice.nlp.classifier import MockDistressClassifier, IndicBERTClassifier


def test_mock_classifier_contextual_examples():
    classifier = MockDistressClassifier()

    # Example 1: Assertive boundary
    res1 = classifier.classify("Please leave me alone.")
    assert res1.category == "ASSERTIVE_BOUNDARY"
    assert res1.distress_score is None

    # Example 2: Distress
    res2 = classifier.classify("Please leave me alone! Help me!")
    assert res2.category == "POSSIBLE_DISTRESS"
    assert res2.distress_score is None

    # Example 3: Verbal conflict
    res3 = classifier.classify("I am arguing with my partner. I want to be alone.")
    assert res3.category in ["VERBAL_CONFLICT", "ASSERTIVE_BOUNDARY"]

    # Example 4: Threat
    res4 = classifier.classify("Come near me again and I will hurt you.")
    assert res4.category == "POSSIBLE_THREAT"

    # Example 5: Normal conversation
    res5 = classifier.classify("I am on the bus heading home now.")
    assert res5.category == "NORMAL_CONVERSATION"


def test_indicbert_classifier_fallback():
    classifier = IndicBERTClassifier()
    res = classifier.classify("Please leave me alone! Help me!")
    assert res.category == "POSSIBLE_DISTRESS"
    assert res.model_status in ["indicbert_experimental", "indicbert_finetuned"]
