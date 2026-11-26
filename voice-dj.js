"use strict";

/**
 * Rishi Music Pro 30 - Advanced Offline Voice DJ Engine
 */
class VoiceDJ {
  constructor(options = {}) {
    this.tracksGetter = options.tracksGetter || (() => []);
    this.onPlay = options.onPlay || (() => {});
    this.onPause = options.onPause || (() => {});
    this.onNext = options.onNext || (() => {});
    this.onPrev = options.onPrev || (() => {});
    this.onSelectTrack = options.onSelectTrack || (() => {});
    
    this.recognition = null;
    this.isListening = false;
    this.synth = window.speechSynthesis;
    
    this.initRecognition();
  }

  initRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      console.warn("Speech Recognition API is not supported in this browser.");
      return;
    }

    this.recognition = new SpeechRec();
    this.recognition.continuous = false;
    this.recognition.interimResults = false;
    this.recognition.lang = "en-US";

    this.recognition.onstart = () => {
      this.isListening = true;
      this.updateUIState("listening", "Listening to your command...");
    };

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      this.updateUIState("heard", `You said: "${transcript}"`);
      this.processCommand(transcript);
    };

    this.recognition.onerror = (event) => {
      console.warn("Voice DJ Error:", event.error);
      this.isListening = false;
      this.updateUIState("idle", "Voice DJ ready");
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.updateUIState("idle", "Voice DJ ready");
    };
  }

  toggleListening() {
    if (!this.recognition) {
      alert("Voice recognition is not available on this device.");
      return;
    }
    if (this.isListening) {
      this.recognition.stop();
    } else {
      try {
        this.recognition.start();
      } catch (err) {
        console.error(err);
      }
    }
  }

  processCommand(rawText) {
    const text = rawText.toLowerCase();

    // 1. Playback Controls
    if (/(pause|stop|shut up)/.test(text)) {
      this.onPause();
      this.speak("Pausing music playback.");
      return;
    }
    if (/(play|resume|start)/.test(text)) {
      this.onPlay();
      this.speak("Resuming music.");
      return;
    }
    if (/(next|skip|forward)/.test(text)) {
      this.onNext();
      this.speak("Skipping to next track.");
      return;
    }
    if (/(previous|back|last song)/.test(text)) {
      this.onPrev();
      this.speak("Going to previous track.");
      return;
    }

    // 2. Intelligent Library Search & Match (Offline AI)
    const tracks = this.tracksGetter();
    if (!tracks || !tracks.length) {
      this.speak("Your library is empty. Import songs first.");
      return;
    }

    // Clean query text for matching
    const query = text.replace(/play|song|track|by|artist/g, "").trim();
    
    // Exact or partial match search
    const match = tracks.find(t => 
      t.title.toLowerCase().includes(query) || 
      t.director.toLowerCase().includes(query)
    );

    if (match) {
      const idx = tracks.indexOf(match);
      this.onSelectTrack(idx);
      this.speak(`Now playing ${match.title}`);
    } else {
      // Fallback AI behavior: pick a smart random track or notify user
      this.speak(`I couldn't find ${query}. Playing a random track instead.`);
      const rndIdx = Math.floor(Math.random() * tracks.length);
      this.onSelectTrack(rndIdx);
    }
  }

  speak(text) {
    const replyEl = document.getElementById("rvdj-reply");
    if (replyEl) replyEl.textContent = text;
    
    const cardEl = document.getElementById("rvdj-card");
    if (cardEl) cardEl.classList.add("open");

    if (!this.synth) return;
    try { this.synth.cancel(); } catch(_) {}

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 1.1;
    this.synth.speak(utterance);
  }

  updateUIState(state, message) {
    const heardEl = document.getElementById("rvdj-heard");
    const widgetEl = document.getElementById("rvdj-widget");
    const micEl = document.getElementById("mic");

    if (heardEl) heardEl.textContent = message;
    if (widgetEl) widgetEl.classList.toggle("listening", state === "listening");
    if (micEl) micEl.classList.toggle("on", state === "listening");
  }
}
