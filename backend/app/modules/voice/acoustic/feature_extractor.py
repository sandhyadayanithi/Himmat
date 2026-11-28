"""Acoustic feature extractor using librosa, numpy, and scipy."""

import logging
from typing import Optional
import numpy as np
from app.modules.voice.schemas import AcousticFeaturesSchema

logger = logging.getLogger(__name__)


class AcousticFeatureExtractor:
    """
    Extracts fundamental acoustic features from raw speech audio.
    Computes:
    - Fundamental frequency (F0 / pitch) statistics
    - Root mean square (RMS) energy
    - Zero-crossing rate (ZCR)
    - Spectral centroid
    - Speech duration
    """

    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = sample_rate

    def extract_features(self, audio_path: str) -> AcousticFeaturesSchema:
        """
        Load audio from audio_path and extract normalized acoustic features.
        Returns AcousticFeaturesSchema with nulls on unvoiced or failed segments.
        Supports automatic ffmpeg/soundfile fallback for WebM/Opus audio from browsers.
        """
        try:
            import librosa
            import soundfile as sf
            import subprocess
            import tempfile
            import os

            load_target = audio_path
            temp_wav = None

            # Browser WebM / Opus often lacks direct libsndfile support on Windows.
            # Convert to temporary WAV using FFmpeg if needed.
            if audio_path.lower().endswith(('.webm', '.ogg', '.m4a', '.mp4')):
                try:
                    temp_wav_file = tempfile.NamedTemporaryFile(delete=False, suffix=".wav")
                    temp_wav = temp_wav_file.name
                    temp_wav_file.close()

                    # Run ffmpeg conversion
                    cmd = [
                        "ffmpeg", "-y", "-i", audio_path,
                        "-vn", "-ar", str(self.sample_rate), "-ac", "1",
                        temp_wav
                    ]
                    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    if res.returncode == 0 and os.path.exists(temp_wav) and os.path.getsize(temp_wav) > 44:
                        load_target = temp_wav
                except Exception as conv_err:
                    logger.debug(f"FFmpeg conversion skipped/failed: {conv_err}")

            try:
                # Load audio at consistent sample rate (mono)
                y, sr = librosa.load(load_target, sr=self.sample_rate, mono=True)
            finally:
                if temp_wav and os.path.exists(temp_wav):
                    try:
                        os.remove(temp_wav)
                    except OSError:
                        pass
            if y is None or len(y) == 0:
                logger.warning(f"Audio file at {audio_path} is empty.")
                return AcousticFeaturesSchema()

            duration = float(librosa.get_duration(y=y, sr=sr))

            # 1. RMS Energy & Active Speech Mask (isolates active speech from silence)
            rms = librosa.feature.rms(y=y)
            rms_frames = rms[0] if rms.size > 0 else np.array([])
            active_mask = rms_frames > 0.005 if rms_frames.size > 0 else np.array([], dtype=bool)
            speech_activity_ratio = (
                float(np.mean(active_mask)) if active_mask.size > 0 else 0.0
            )
            active_rms = rms_frames[active_mask] if np.any(active_mask) else rms_frames
            mean_rms = float(np.mean(active_rms)) if active_rms.size > 0 else None
            energy_variation = float(np.std(active_rms)) if active_rms.size > 0 else None

            # 2. Fundamental frequency (F0 / Pitch) via fast librosa.yin + median smoothing
            mean_pitch: Optional[float] = None
            pitch_variation: Optional[float] = None
            try:
                from scipy.signal import medfilt

                f0 = librosa.yin(
                    y,
                    fmin=75.0,
                    fmax=450.0,
                    sr=sr,
                    frame_length=2048,
                )
                if rms_frames.size == f0.size:
                    valid_mask = (~np.isnan(f0)) & (f0 >= 75.0) & (f0 <= 450.0) & active_mask
                else:
                    valid_mask = (~np.isnan(f0)) & (f0 >= 75.0) & (f0 <= 450.0)
                valid_f0 = f0[valid_mask]
                if len(valid_f0) >= 3:
                    valid_f0 = medfilt(valid_f0, kernel_size=3)
                if len(valid_f0) > 0:
                    mean_pitch = float(np.mean(valid_f0))
                    pitch_variation = float(np.std(valid_f0))
            except Exception as e:
                logger.warning(f"Pitch extraction encountered error: {e}")

            # 3. Zero-Crossing Rate (ZCR) over active frames
            zcr = librosa.feature.zero_crossing_rate(y)
            zcr_frames = zcr[0] if zcr.size > 0 else np.array([])
            if zcr_frames.size == active_mask.size and np.any(active_mask):
                zcr_frames = zcr_frames[active_mask]
            mean_zcr = float(np.mean(zcr_frames)) if zcr_frames.size > 0 else None

            # 4. Spectral Centroid over active frames
            spectral_centroids = librosa.feature.spectral_centroid(y=y, sr=sr)
            sc_frames = spectral_centroids[0] if spectral_centroids.size > 0 else np.array([])
            if sc_frames.size == active_mask.size and np.any(active_mask):
                sc_frames = sc_frames[active_mask]
            mean_spectral_centroid = float(np.mean(sc_frames)) if sc_frames.size > 0 else None

            return AcousticFeaturesSchema(
                mean_pitch=round(mean_pitch, 2) if mean_pitch is not None else None,
                pitch_variation=round(pitch_variation, 2) if pitch_variation is not None else None,
                rms_energy=round(mean_rms, 4) if mean_rms is not None else None,
                energy_variation=round(energy_variation, 4) if energy_variation is not None else None,
                zero_crossing_rate=round(mean_zcr, 4) if mean_zcr is not None else None,
                speech_duration=round(duration, 2) if duration is not None else None,
                speech_activity_ratio=round(speech_activity_ratio, 2),
                spectral_centroid_mean=round(mean_spectral_centroid, 2) if mean_spectral_centroid is not None else None,
            )

        except Exception as e:
            logger.error(f"Acoustic feature extraction failed for {audio_path}: {e}")
            return AcousticFeaturesSchema()
