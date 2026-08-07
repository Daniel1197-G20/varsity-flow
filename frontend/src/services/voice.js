/**
 * Varsity AI Voice Engine
 * Handles Web Speech API (SpeechSynthesis) Text-to-Speech & Speech Recognition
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

    if (this.synth) {
      this.loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  loadVoices() {
    if (!this.synth) return [];
    this.voices = this.synth.getVoices().sort((a, b) => {
      // Prioritize English & natural voices
      const aEng = a.lang.startsWith('en');
      const bEng = b.lang.startsWith('en');
      if (aEng && !bEng) return -1;
      if (!aEng && bEng) return 1;
      return a.name.localeCompare(b.name);
    });

    if (!this.selectedVoice && this.voices.length > 0) {
      // Default to Google/Apple/Microsoft English voice if found
      const defaultVoice =
        this.voices.find((v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Karen') || v.name.includes('Microsoft'))) ||
        this.voices.find((v) => v.lang.startsWith('en')) ||
        this.voices[0];
      this.selectedVoice = defaultVoice;
    }

    this.notifyStateChange();
    return this.voices;
  }

  getVoices() {
    if (this.voices.length === 0 && this.synth) {
      this.loadVoices();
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
    const state = {
      voices: this.voices,
      selectedVoice: this.selectedVoice,
      rate: this.rate,
      pitch: this.pitch,
      autoPlay: this.autoPlay,
      currentlySpeakingId: this.currentlySpeakingId,
      isSpeaking: Boolean(this.synth?.speaking),
      isPaused: Boolean(this.synth?.paused),
    };
    this.onStateChangeCallbacks.forEach((cb) => cb(state));
  }

  cleanTextForSpeech(text) {
    if (!text) return '';
    // Strip markdown formatting symbols like **, ##, ``` for smooth speech output
    return text
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_#~]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();
  }

  speak(text, id = 'global', onEnd = null) {
    if (!this.synth) {
      console.warn('Web Speech API is not supported in this browser.');
      return;
    }

    this.stop(); // Stop any active speech before starting new speech

    const clean = this.cleanTextForSpeech(text);
    if (!clean) return;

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
  }

  pause() {
    if (this.synth && this.synth.speaking) {
      this.synth.pause();
      this.notifyStateChange();
    }
  }

  resume() {
    if (this.synth && this.synth.paused) {
      this.synth.resume();
      this.notifyStateChange();
    }
  }

  stop() {
    if (this.synth) {
      this.synth.cancel();
      this.currentlySpeakingId = null;
      this.notifyStateChange();
    }
  }

  // Speech Recognition (Speech to Text for microphone input)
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
