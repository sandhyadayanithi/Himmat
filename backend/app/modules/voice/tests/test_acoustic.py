"""Tests for Acoustic Feature Extraction using librosa."""

import os
import tempfile
import numpy as np
import scipy.io.wavfile as wavfile
from app.modules.voice.acoustic.feature_extractor import AcousticFeatureExtractor


def generate_test_wav(duration: float = 1.0, freq: float = 220.0, sample_rate: int = 16000) -> str:
    """Generate a temporary sine-wave wav file for testing."""
    t = np.linspace(0, duration, int(sample_rate * duration), endpoint=False)
    # Sine wave
    audio_data = (0.5 * np.sin(2 * np.pi * freq * t) * 32767).astype(np.int16)
    temp_wav = tempfile.NamedTemporaryFile(delete=False, suffix=".wav")
    wavfile.write(temp_wav.name, sample_rate, audio_data)
    temp_wav.close()
    return temp_wav.name


def test_acoustic_feature_extractor():
    temp_path = generate_test_wav(duration=1.0, freq=220.0)
    try:
        extractor = AcousticFeatureExtractor(sample_rate=16000)
        features = extractor.extract_features(temp_path)

        assert features.speech_duration is not None
        assert abs(features.speech_duration - 1.0) < 0.2
        assert features.rms_energy is not None
        assert features.energy_variation is not None
        assert features.speech_activity_ratio is not None
        assert features.speech_activity_ratio > 0.5
        assert features.zero_crossing_rate is not None
        assert features.spectral_centroid_mean is not None
        if features.mean_pitch is not None:
            # Should be close to 220 Hz
            assert 180 <= features.mean_pitch <= 260
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)
