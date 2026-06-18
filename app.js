/**
 * AetherGuess - Game Core Logic
 */

// --- GAME STATE ---
const state = {
  difficulty: 'easy', // easy, medium, hard, custom
  min: 1,
  max: 50,
  targetNumber: 0,
  attempts: 0,
  history: [],
  startTime: null,
  soundEnabled: true,
  stats: {
    gamesWon: 0,
    bestAttempts: Infinity
  }
};

// --- DOM ELEMENTS ---
const dom = {
  // Screens
  screenSetup: document.getElementById('screen-setup'),
  screenGame: document.getElementById('screen-game'),
  screenWin: document.getElementById('screen-win'),
  gameCard: document.getElementById('game-card'),
  
  // Interactive Elements
  diffCards: document.querySelectorAll('.diff-card'),
  customRangeForm: document.getElementById('custom-range-form'),
  customMinInput: document.getElementById('custom-min'),
  customMaxInput: document.getElementById('custom-max'),
  customDiffCard: document.getElementById('custom-diff-card'),
  customRangeText: document.getElementById('custom-range-text'),
  
  startGameBtn: document.getElementById('start-game-btn'),
  playAgainBtn: document.getElementById('play-again-btn'),
  giveUpBtn: document.getElementById('give-up-btn'),
  
  guessForm: document.getElementById('guess-form'),
  guessInput: document.getElementById('guess-input'),
  submitGuessBtn: document.getElementById('submit-guess-btn'),
  
  // Displays & Information
  attemptCounter: document.getElementById('attempt-counter'),
  targetRangeDisplay: document.getElementById('target-range-display'),
  feedbackDisplay: document.getElementById('feedback-display'),
  feedbackIcon: document.getElementById('feedback-icon'),
  feedbackText: document.getElementById('feedback-text'),
  guessHistory: document.getElementById('guess-history'),
  
  // Win stats
  winTargetNum: document.getElementById('win-target-num'),
  winAttempts: document.getElementById('win-attempts'),
  winTime: document.getElementById('win-time'),
  
  // Footer Stats
  statsBest: document.getElementById('stats-best'),
  statsGames: document.getElementById('stats-games'),
  
  // Utility Controls
  soundToggleBtn: document.getElementById('sound-toggle-btn'),
  soundIconOn: document.getElementById('sound-icon-on'),
  soundIconOff: document.getElementById('sound-icon-off'),
  rulesBtn: document.getElementById('rules-btn'),
  rulesModal: document.getElementById('rules-modal'),
  closeRulesBtn: document.getElementById('close-rules-btn')
};

// --- SOUND EFFECTS (Web Audio API Synthesizer) ---
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function playSound(type) {
  if (!state.soundEnabled) return;
  try {
    initAudio();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    const now = audioCtx.currentTime;
    
    switch (type) {
      case 'click':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, now);
        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
        
      case 'start':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.2);
        gainNode.gain.setValueAtTime(0.1, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
        
      case 'too-high':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(550, now + 0.15);
        gainNode.gain.setValueAtTime(0.06, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
        
      case 'too-low':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(350, now);
        osc.frequency.linearRampToValueAtTime(200, now + 0.15);
        gainNode.gain.setValueAtTime(0.06, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
        
      case 'win':
        // Ascending chord arpeggio C4 (261.63), E4 (329.63), G4 (392.00), C5 (523.25)
        const notes = [261.63, 329.63, 392.00, 523.25];
        notes.forEach((freq, index) => {
          const o = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, now + index * 0.1);
          g.gain.setValueAtTime(0.08, now + index * 0.1);
          g.gain.exponentialRampToValueAtTime(0.001, now + index * 0.1 + 0.3);
          o.connect(g);
          g.connect(audioCtx.destination);
          o.start(now + index * 0.1);
          o.stop(now + index * 0.1 + 0.3);
        });
        break;
        
      case 'error':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(120, now);
        gainNode.gain.setValueAtTime(0.15, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
        break;
    }
  } catch (err) {
    console.error('Audio synthesis failed:', err);
  }
}

// --- CANVAS GRAPHICS ENGINES ---

// 1. Constellation Background Particles
const bgCanvas = document.getElementById('particles-canvas');
const bgCtx = bgCanvas.getContext('2d');
let bgParticles = [];
let animFrameId = null;

function resizeCanvas() {
  bgCanvas.width = window.innerWidth;
  bgCanvas.height = window.innerHeight;
}

class BgParticle {
  constructor() {
    this.reset();
    this.y = Math.random() * bgCanvas.height;
  }
  
  reset() {
    this.x = Math.random() * bgCanvas.width;
    this.y = bgCanvas.height + 10;
    this.size = Math.random() * 2.5 + 0.5;
    this.speedY = -(Math.random() * 0.5 + 0.1);
    this.speedX = (Math.random() - 0.5) * 0.2;
    this.alpha = Math.random() * 0.5 + 0.1;
  }
  
  update() {
    this.x += this.speedX;
    this.y += this.speedY;
    if (this.y < -10 || this.x < -10 || this.x > bgCanvas.width + 10) {
      this.reset();
    }
  }
  
  draw() {
    bgCtx.beginPath();
    bgCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    bgCtx.fillStyle = `rgba(138, 43, 226, ${this.alpha})`;
    bgCtx.shadowBlur = 5;
    bgCtx.shadowColor = '#8a2be2';
    bgCtx.fill();
    bgCtx.shadowBlur = 0; // reset
  }
}

function initBgParticles() {
  resizeCanvas();
  bgParticles = [];
  const count = Math.min(Math.floor(bgCanvas.width / 20), 60);
  for (let i = 0; i < count; i++) {
    bgParticles.push(new BgParticle());
  }
}

function animateBg() {
  bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
  
  // Update & Draw particles
  bgParticles.forEach(p => {
    p.update();
    p.draw();
  });
  
  // Draw subtle lines between nearby particles
  bgCtx.beginPath();
  for (let i = 0; i < bgParticles.length; i++) {
    for (let j = i + 1; j < bgParticles.length; j++) {
      const dx = bgParticles[i].x - bgParticles[j].x;
      const dy = bgParticles[i].y - bgParticles[j].y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < 100) {
        const alpha = (1 - dist / 100) * 0.15;
        bgCtx.moveTo(bgParticles[i].x, bgParticles[i].y);
        bgCtx.lineTo(bgParticles[j].x, bgParticles[j].y);
        bgCtx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
        bgCtx.lineWidth = 0.5;
      }
    }
  }
  bgCtx.stroke();
  
  animFrameId = requestAnimationFrame(animateBg);
}

// 2. Victory Confetti Engine
const confettiCanvas = document.getElementById('confetti-canvas');
const confCtx = confettiCanvas.getContext('2d');
let confettiParticles = [];
let confettiFrameId = null;

class ConfettiParticle {
  constructor() {
    this.x = Math.random() * confettiCanvas.width;
    this.y = -20;
    this.size = Math.random() * 8 + 6;
    this.color = `hsl(${Math.random() * 360}, 90%, 60%)`;
    this.vx = (Math.random() - 0.5) * 6;
    this.vy = Math.random() * 4 + 4;
    this.rotation = Math.random() * Math.PI;
    this.rotationSpeed = (Math.random() - 0.5) * 0.15;
    this.drag = 0.98;
  }
  
  update() {
    this.vy += 0.1; // gravity
    this.vx *= this.drag;
    this.x += this.vx;
    this.y += this.vy;
    this.rotation += this.rotationSpeed;
  }
  
  draw() {
    confCtx.save();
    confCtx.translate(this.x, this.y);
    confCtx.rotate(this.rotation);
    confCtx.fillStyle = this.color;
    confCtx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
    confCtx.restore();
  }
}

function startConfetti() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
  confettiParticles = [];
  for (let i = 0; i < 150; i++) {
    confettiParticles.push(new ConfettiParticle());
  }
  animateConfetti();
}

function animateConfetti() {
  confCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  
  let active = false;
  confettiParticles.forEach(p => {
    p.update();
    p.draw();
    if (p.y < confettiCanvas.height) {
      active = true;
    }
  });
  
  if (active) {
    confettiFrameId = requestAnimationFrame(animateConfetti);
  } else {
    confCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
}

function stopConfetti() {
  if (confettiFrameId) {
    cancelAnimationFrame(confettiFrameId);
    confettiFrameId = null;
  }
  confCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
}


// --- CORE GAME ACTIONS ---

// 1. Load & Update Statistics from LocalStorage
function loadStats() {
  const saved = localStorage.getItem('aetherguess_stats');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state.stats.gamesWon = parsed.gamesWon || 0;
      state.stats.bestAttempts = parsed.bestAttempts || Infinity;
    } catch (e) {
      console.warn('Error reading stored stats:', e);
    }
  }
  updateStatsDisplay();
}

function saveStats() {
  localStorage.setItem('aetherguess_stats', JSON.stringify(state.stats));
  updateStatsDisplay();
}

function updateStatsDisplay() {
  dom.statsGames.textContent = state.stats.gamesWon;
  dom.statsBest.textContent = state.stats.bestAttempts === Infinity ? '--' : state.stats.bestAttempts;
}

// 2. Card Shake Effect (Error feedback)
function triggerCardShake() {
  dom.gameCard.classList.add('shake-animation');
  setTimeout(() => {
    dom.gameCard.classList.remove('shake-animation');
  }, 500);
}

// 3. Screen Navigation
function switchScreen(targetScreen) {
  // Hide all screens
  [dom.screenSetup, dom.screenGame, dom.screenWin].forEach(screen => {
    screen.classList.remove('active');
    screen.classList.add('hidden');
  });
  
  // Show target screen
  targetScreen.classList.remove('hidden');
  // Small timeout to allow browser layout compute before trigger transition
  setTimeout(() => {
    targetScreen.classList.add('active');
  }, 30);
}

// 4. Game Startup
function startGame() {
  // 1. Calculate boundaries
  if (state.difficulty === 'custom') {
    const minVal = parseInt(dom.customMinInput.value, 10);
    const maxVal = parseInt(dom.customMaxInput.value, 10);
    
    if (isNaN(minVal) || isNaN(maxVal) || minVal < 1 || maxVal <= minVal) {
      playSound('error');
      triggerCardShake();
      alert('Please enter a valid Custom Range (Min must be >= 1, Max must be greater than Min).');
      return;
    }
    state.min = minVal;
    state.max = maxVal;
  } else {
    // Easy, Medium, Hard
    const diffRanges = {
      easy: [1, 50],
      medium: [1, 100],
      hard: [1, 250]
    };
    const range = diffRanges[state.difficulty];
    state.min = range[0];
    state.max = range[1];
  }
  
  // 2. Choose secret target number
  state.targetNumber = Math.floor(Math.random() * (state.max - state.min + 1)) + state.min;
  console.log(`[Cheat] Target number: ${state.targetNumber}`); // For debugging / evaluation
  
  // 3. Reset stats for this game
  state.attempts = 0;
  state.history = [];
  state.startTime = new Date();
  
  // 4. Reset DOM states
  dom.attemptCounter.textContent = '0';
  dom.targetRangeDisplay.textContent = `${state.min} – ${state.max}`;
  dom.guessInput.value = '';
  dom.guessInput.min = state.min;
  dom.guessInput.max = state.max;
  dom.guessInput.placeholder = `Between ${state.min} and ${state.max}...`;
  
  // Reset feedback
  dom.feedbackDisplay.className = 'feedback-display';
  dom.feedbackIcon.textContent = '🔮';
  dom.feedbackText.textContent = 'Enter your first guess!';
  
  // Clear history items
  dom.guessHistory.innerHTML = '<span class="history-placeholder">No attempts made yet</span>';
  
  // 5. Sound and navigation
  playSound('start');
  switchScreen(dom.screenGame);
  
  // Focus guess input
  setTimeout(() => dom.guessInput.focus(), 300);
}

// 5. Guess Evaluation
function handleGuessSubmit(e) {
  e.preventDefault();
  
  const guessValStr = dom.guessInput.value.trim();
  const guess = parseInt(guessValStr, 10);
  
  // Validation checks
  if (guessValStr === '' || isNaN(guess)) {
    showErrorFeedback('Please enter a valid number!');
    return;
  }
  
  if (guess < state.min || guess > state.max) {
    showErrorFeedback(`Must be between ${state.min} and ${state.max}!`);
    return;
  }
  
  // Clear any error states on feedback display
  dom.feedbackDisplay.classList.remove('error');
  
  // Check if guess already exists in history to avoid duplicate attempts penalties
  const isDuplicate = state.history.some(h => h.guess === guess);
  if (isDuplicate) {
    showErrorFeedback('You already guessed that number!');
    return;
  }
  
  // Clear input
  dom.guessInput.value = '';
  
  // Increment Attempts
  state.attempts++;
  dom.attemptCounter.textContent = state.attempts;
  
  // Evaluate Guess
  if (guess === state.targetNumber) {
    // Win Condition
    handleWin();
  } else if (guess > state.targetNumber) {
    // Too High
    showFeedback('too-high', 'Too High! Try a lower number.', '👇');
    addHistoryItem(guess, 'too-high');
    playSound('too-high');
  } else {
    // Too Low
    showFeedback('too-low', 'Too Low! Try a higher number.', '👆');
    addHistoryItem(guess, 'too-low');
    playSound('too-low');
  }
  
  dom.guessInput.focus();
}

// 6. Validation Error Visual Handler
function showErrorFeedback(message) {
  playSound('error');
  triggerCardShake();
  
  // Temporarily swap feedback display text
  dom.feedbackDisplay.classList.add('error');
  dom.feedbackIcon.textContent = '⚠️';
  dom.feedbackText.textContent = message;
}

// 7. General Feedback Animations
function showFeedback(type, text, icon) {
  dom.feedbackDisplay.className = `feedback-display ${type} pulse`;
  dom.feedbackIcon.textContent = icon;
  dom.feedbackText.textContent = text;
  
  // Clear pulse animation so it can trigger again on next guess
  setTimeout(() => {
    dom.feedbackDisplay.classList.remove('pulse');
  }, 800);
}

// 8. History Logger
function addHistoryItem(guess, type) {
  // Store state
  state.history.push({ guess, type });
  
  // Remove placeholder if present
  const placeholder = dom.guessHistory.querySelector('.history-placeholder');
  if (placeholder) {
    dom.guessHistory.innerHTML = '';
  }
  
  // Create pill element
  const pill = document.createElement('span');
  pill.className = `guess-pill ${type}`;
  
  const label = type === 'too-high' ? 'High' : 'Low';
  pill.innerHTML = `
    <span class="indicator-dot"></span>
    <strong>${guess}</strong>
  `;
  pill.setAttribute('title', `${guess} was too ${label.toLowerCase()}`);
  
  // Append to history container
  dom.guessHistory.appendChild(pill);
  
  // Auto scroll history list to the right/end if overflowing
  dom.guessHistory.scrollLeft = dom.guessHistory.scrollWidth;
}

// 9. Win Visuals and Record Sync
function handleWin() {
  playSound('win');
  startConfetti();
  
  // Compute duration
  const endTime = new Date();
  const timeElapsedSec = Math.floor((endTime - state.startTime) / 1000);
  
  // Update Win statistics cards
  dom.winTargetNum.textContent = state.targetNumber;
  dom.winAttempts.textContent = state.attempts;
  dom.winTime.textContent = `${timeElapsedSec}s`;
  
  // Sync global records
  state.stats.gamesWon++;
  if (state.attempts < state.stats.bestAttempts) {
    state.stats.bestAttempts = state.attempts;
  }
  saveStats();
  
  // Switch Screen
  switchScreen(dom.screenWin);
}


// --- EVENT BINDING & INTERACTIVITY ---

function initEvents() {
  
  // 1. Difficulty Card selection
  dom.diffCards.forEach(card => {
    card.addEventListener('click', () => {
      playSound('click');
      dom.diffCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      
      const difficulty = card.dataset.difficulty;
      state.difficulty = difficulty;
      
      if (difficulty === 'custom') {
        dom.customRangeForm.classList.remove('hidden');
        updateCustomRangeDisplay();
      } else {
        dom.customRangeForm.classList.add('hidden');
      }
    });
  });
  
  // 2. Custom Input Bounds Sync text in Setup Card
  function updateCustomRangeDisplay() {
    const minVal = parseInt(dom.customMinInput.value, 10) || 1;
    const maxVal = parseInt(dom.customMaxInput.value, 10) || 1000;
    dom.customRangeText.textContent = `${minVal} – ${maxVal}`;
  }
  
  dom.customMinInput.addEventListener('input', updateCustomRangeDisplay);
  dom.customMaxInput.addEventListener('input', updateCustomRangeDisplay);
  
  // 3. Button Clicks & Forms
  dom.startGameBtn.addEventListener('click', startGame);
  
  dom.guessForm.addEventListener('submit', handleGuessSubmit);
  
  dom.giveUpBtn.addEventListener('click', () => {
    playSound('click');
    if (confirm('Are you sure you want to give up on this attempt?')) {
      switchScreen(dom.screenSetup);
    }
  });
  
  dom.playAgainBtn.addEventListener('click', () => {
    playSound('click');
    stopConfetti();
    switchScreen(dom.screenSetup);
  });
  
  // 4. Utility Action Triggers
  dom.soundToggleBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    if (state.soundEnabled) {
      dom.soundIconOn.classList.remove('hidden');
      dom.soundIconOff.classList.add('hidden');
      playSound('click');
    } else {
      dom.soundIconOn.classList.add('hidden');
      dom.soundIconOff.classList.remove('hidden');
    }
  });
  
  dom.rulesBtn.addEventListener('click', () => {
    playSound('click');
    dom.rulesModal.showModal();
  });
  
  dom.closeRulesBtn.addEventListener('click', () => {
    playSound('click');
    dom.rulesModal.close();
  });
  
  // Close dialog on clicking outside content area
  dom.rulesModal.addEventListener('click', (e) => {
    const rect = dom.rulesModal.getBoundingClientRect();
    const isInDialog = (
      rect.top <= e.clientY &&
      e.clientY <= rect.top + rect.height &&
      rect.left <= e.clientX &&
      e.clientX <= rect.left + rect.width
    );
    if (!isInDialog) {
      dom.rulesModal.close();
    }
  });
  
  // Prevent form submits from breaking on enter key press inside modals
  window.addEventListener('resize', () => {
    resizeCanvas();
    if (confettiFrameId) {
      confettiCanvas.width = window.innerWidth;
      confettiCanvas.height = window.innerHeight;
    }
  });
}


// --- INITIALIZATION ON LOAD ---
document.addEventListener('DOMContentLoaded', () => {
  initBgParticles();
  animateBg();
  loadStats();
  initEvents();
});
