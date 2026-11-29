export type AudioRecorderState =
  | 'IDLE'
  | 'REQUESTING_PERMISSION'
  | 'RECORDING'
  | 'UPLOADING'
  | 'TRANSCRIBING'
  | 'ANALYZING'
  | 'COMPLETED'
  | 'ERROR'
  | 'INTERRUPTED';

export type SupportedLanguage = 'auto' | 'en' | 'hi' | 'ta' | 'te' | 'ml' | 'kn';

export const SUPPORTED_LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'auto', label: 'Auto (EN / HI / TA / TE / ML / KN)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
];

export interface AcousticFeatures {
  mean_pitch: number | null;
  pitch_variation: number | null;
  rms_energy: number | null;
  energy_variation?: number | null;
  zero_crossing_rate: number | null;
  speech_duration: number | null;
  speech_activity_ratio?: number | null;
  spectral_centroid_mean?: number | null;
}

export interface TextAnalysis {
  category: string;
  distress_score: number | null;
  confidence: number | null;
  model_status: string;
}

export interface AcousticAnalysis {
  features: AcousticFeatures;
  distress_score: number | null;
  model_status: string;
}

export interface VoiceAnalyzeResponse {
  session_id: string;
  transcript: string;
  detected_language: string | null;
  text_distress_score: number | null;
  acoustic_distress_score: number | null;
  context_category: string | null;
  analysis_confidence: number | null;
  processing_status: string;
  timestamp: string;
  text_analysis?: TextAnalysis;
  acoustic_analysis?: AcousticAnalysis;
}

export interface VoiceModuleState {
  recorderState: AudioRecorderState;
  hasPermission: boolean;
  permissionError: string | null;
  lastTranscript: string | null;
  detectedLanguage: string | null;
  lastResponse: VoiceAnalyzeResponse | null;
  error: string | null;
  isInterrupted: boolean;
  interruptionReason: string | null;
}
