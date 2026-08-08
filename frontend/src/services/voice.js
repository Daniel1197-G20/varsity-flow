import { generateSpeechAudio, transcribeAudio } from "./api";

/**
 * Varsity AI Voice Engine
 * Handles ElevenLabs TTS audio streaming with Web Speech API fallback,
 * and MediaRecorder audio recording for OpenAI Whisper STT transcription.
 */

class VoiceEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voices = [];
    this.selectedVoice = null;
    this.rate = 1.0;
    this.pitch = 1.0;
    this.volume = 1.0;
    this.autoPlay = false;
    this.currentlySpeakingId = null;
    this.onStateChangeCallbacks = new Set();

    // Audio player for ElevenLabs TTS
    this.audioElement = typeof window !== 'undefined' ? new Audio() : null;
    this.audioObjectUrl = null;

    // MediaRecorder for mic input (Whisper STT)
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.isRecording = false;

    if (this.synth) {
      this.loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.loadVoices();
      }
    }

    if (this.audioElement) {
      this.audioElement.onended = () => {
        this.currentlySpeakingId = null;
        this.cleanupAudioUrl();
        this.notifyStateChange();
      };
      this.audioElement.onerror = () => {
        this.currentlySpeakingId = null;
        this.cleanupAudioUrl();
        this.notifyStateChange();
      };
    }
  }

  cleanupAudioUrl() {
    if (this.audioObjectUrl) {
      URL.revokeObjectURL(this.audioObjectUrl);
      this.audioObjectUrl = null;
    }
  }

  loadVoices(shouldNotify = true) {
    if (!this.synth) return [];
    this.voices = this.synth.getVoices().sort((a, b) => {
      const aEng = a.lang.startsWith('en');
      const bEng = b.lang.startsWith('en');
      if (aEng && !bEng) return -1;
      if (!aEng && bEng) return 1;
      return a.name.localeCompare(b.name);
    });

    if (!this.selectedVoice && this.voices.length > 0) {
      const defaultVoice =
        this.voices.find((v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Karen') || v.name.includes('Microsoft'))) ||
        this.voices.find((v) => v.lang.startsWith('en')) ||
        this.voices[0];
      this.selectedVoice = defaultVoice;
    }

    if (shouldNotify) {
      this.notifyStateChange();
    }
    return this.voices;
  }

  getVoices() {
    if (this.voices.length === 0 && this.synth) {
      this.loadVoices(false);
    }
    return this.voices;
  }

  setVoice(voiceName) {
    const voice = this.voices.find((v) => v.name === voiceName);
    if (voice) {
      this.selectedVoice = voice;
      this.notifyStateChange();
    }
  }

  setRate(rate) {
    this.rate = parseFloat(rate);
    if (this.audioElement) {
      this.audioElement.playbackRate = this.rate;
    }
    this.notifyStateChange();
  }

  setPitch(pitch) {
    this.pitch = parseFloat(pitch);
    this.notifyStateChange();
  }

  setAutoPlay(enabled) {
    this.autoPlay = Boolean(enabled);
    this.notifyStateChange();
  }

  subscribe(callback) {
    this.onStateChangeCallbacks.add(callback);
    return () => this.onStateChangeCallbacks.delete(callback);
  }

  notifyStateChange() {
    queueMicrotask(() => {
      const state = {
        voices: this.voices,
        selectedVoice: this.selectedVoice,
        rate: this.rate,
        pitch: this.pitch,
        autoPlay: this.autoPlay,
        currentlySpeakingId: this.currentlySpeakingId,
        isSpeaking: Boolean(this.currentlySpeakingId || this.synth?.speaking || (this.audioElement && !this.audioElement.paused)),
        isPaused: Boolean(this.synth?.paused || (this.audioElement && this.audioElement.paused && this.currentlySpeakingId)),
        isRecording: this.isRecording,
      };
      this.onStateChangeCallbacks.forEach((cb) => cb(state));
    });
  }

  cleanTextForSpeech(text) {
    if (!text) return '';
    return text
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_#~]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();
  }

  async speak(text, id = 'global', customVoiceId = null, onEnd = null) {
    this.stop(); // Stop active speech

    const clean = this.cleanTextForSpeech(text);
    if (!clean) return;

    this.currentlySpeakingId = id;
    this.notifyStateChange();

    // Strategy 1: Try ElevenLabs TTS via Backend
    try {
      const audioUrl = await generateSpeechAudio(clean, customVoiceId);
      if (audioUrl) {
        this.cleanupAudioUrl();
        this.audioObjectUrl = audioUrl;
        this.audioElement.src = audioUrl;
        this.audioElement.playbackRate = this.rate;
        this.audioElement.volume = this.volume;

        this.audioElement.onended = () => {
          this.currentlySpeakingId = null;
          this.cleanupAudioUrl();
          this.notifyStateChange();
          if (onEnd) onEnd();
        };

        await this.audioElement.play();
        return;
      }
    } catch (err) {
      console.warn("ElevenLabs TTS endpoint notice/fallback:", err?.response?.data?.error || err.message);
    }

    // Strategy 2: Web Speech API Fallback
    if (this.synth) {
      const utterance = new SpeechSynthesisUtterance(clean);
      if (this.selectedVoice) {
        utterance.voice = this.selectedVoice;
      }
      utterance.rate = this.rate;
      utterance.pitch = this.pitch;
      utterance.volume = this.volume;

      utterance.onstart = () => {
        this.currentlySpeakingId = id;
        this.notifyStateChange();
      };

      utterance.onend = () => {
        this.currentlySpeakingId = null;
        this.notifyStateChange();
        if (onEnd) onEnd();
      };

      utterance.onerror = (e) => {
        console.error('Speech synthesis error:', e);
        this.currentlySpeakingId = null;
        this.notifyStateChange();
        if (onEnd) onEnd();
      };

      this.synth.speak(utterance);
    } else {
      this.currentlySpeakingId = null;
      this.notifyStateChange();
    }
  }

  pause() {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
    if (this.synth && this.synth.speaking) {
      this.synth.pause();
    }
    this.notifyStateChange();
  }

  resume() {
    if (this.audioElement && this.audioElement.paused && this.currentlySpeakingId) {
      this.audioElement.play();
    }
    if (this.synth && this.synth.paused) {
      this.synth.resume();
    }
    this.notifyStateChange();
  }

  stop() {
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.currentTime = 0;
      this.cleanupAudioUrl();
    }
    if (this.synth) {
      this.synth.cancel();
    }
    this.currentlySpeakingId = null;
    this.notifyStateChange();
  }

  // --- Microphone Recording for Whisper STT ---
  async startRecording() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone access is not supported in this browser environment.");
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.audioChunks = [];

    const options = MediaRecorder.isTypeSupported('audio/webm')
      ? { mimeType: 'audio/webm' }
      : {};

    this.mediaRecorder = new MediaRecorder(stream, options);

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    this.mediaRecorder.start();
    this.isRecording = true;
    this.notifyStateChange();
  }

  async stopRecordingAndTranscribe() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        this.isRecording = false;
        this.notifyStateChange();
        return resolve("");
      }

      this.mediaRecorder.onstop = async () => {
        this.isRecording = false;
        this.notifyStateChange();

        // Stop all tracks on mic stream to release mic icon in browser tab
        if (this.mediaRecorder.stream) {
          this.mediaRecorder.stream.getTracks().forEach((t) => t.stop());
        }

        try {
          const mimeType = this.mediaRecorder.mimeType || 'audio/webm';
          const audioBlob = new Blob(this.audioChunks, { type: mimeType });
          if (audioBlob.size === 0) {
            return resolve("");
          }

          // Transcribe audio using OpenAI Whisper API backend
          const text = await transcribeAudio(audioBlob);
          resolve(text || "");
        } catch (err) {
          console.error("Transcribe failed:", err);
          reject(err);
        }
      };

      this.mediaRecorder.stop();
    });
  }

  // Speech Recognition Fallback (Browser Web Speech API)
  createRecognition(onResult, onError, onEnd) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return null;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join('');
      onResult(transcript, event.results[0].isFinal);
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      if (onError) onError(event.error);
    };

    recognition.onend = () => {
      if (onEnd) onEnd();
    };

    return recognition;
  }
}

export const voiceEngine = new VoiceEngine();
