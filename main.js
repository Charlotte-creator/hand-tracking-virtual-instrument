// Get references to the video and canvas elements
const video = document.getElementById('videoElement');
const canvas = document.getElementById('canvasElement');
const ctx = canvas.getContext('2d');

// Set up responsive canvas while maintaining actual video aspect ratio
function setupResponsiveCanvas(videoWidth = null, videoHeight = null) {
    const container = canvas.parentElement;
    const containerWidth = container.clientWidth;
    const isMobile = window.innerWidth <= 768;
    
    // Use actual video dimensions if available, otherwise fallback to defaults
    const actualVideoWidth = videoWidth || video.videoWidth || 640;
    const actualVideoHeight = videoHeight || video.videoHeight || 480;
    const videoAspectRatio = actualVideoWidth / actualVideoHeight;
    
    console.log(`Actual video dimensions: ${actualVideoWidth}x${actualVideoHeight}, aspect ratio: ${videoAspectRatio.toFixed(2)}`);
    
    // Calculate canvas display size (this is what the user sees)
    let displayWidth, displayHeight;
    
    if (isMobile) {
        displayWidth = Math.min(containerWidth - 20, 400);
        displayHeight = Math.round(displayWidth / videoAspectRatio);
    } else {
        displayWidth = Math.min(actualVideoWidth, 640);
        displayHeight = Math.round(displayWidth / videoAspectRatio);
    }
    
    // Set internal canvas resolution to match actual video dimensions
    // This prevents distortion of the video feed and hand tracking
    canvas.width = actualVideoWidth;
    canvas.height = actualVideoHeight;
    
    // Set CSS size for responsive display
    canvas.style.width = displayWidth + 'px';
    canvas.style.height = displayHeight + 'px';
    
    console.log(`Canvas internal: ${actualVideoWidth}x${actualVideoHeight}, display: ${displayWidth}x${displayHeight}`);
}

// Handle window resize
window.addEventListener('resize', setupResponsiveCanvas);

let isVideoReady = false;
let hands;
let camera;

// Musical notes array (chromatic scale from top to bottom)
const notes = ['B', 'A#', 'A', 'G#', 'G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C'];

// Note frequencies for chromatic scale (C4 to B4)
const noteFrequencies = {
    'C': 261.63,    // C4
    'C#': 277.18,   // C#4
    'D': 293.66,    // D4
    'D#': 311.13,   // D#4
    'E': 329.63,    // E4
    'F': 349.23,    // F4
    'F#': 369.99,   // F#4
    'G': 392.00,    // G4
    'G#': 415.30,   // G#4
    'A': 440.00,    // A4
    'A#': 466.16,   // A#4
    'B': 493.88     // B4
};

// Audio context and state
let audioContext = null;
let isAudioEnabled = false;

// Virtual instrument state
let currentNote = null;
let lastFingerY = null;
let lastNoteTime = 0;
const NOTE_DEBOUNCE_MS = 100; // Minimum time between note changes (reduced for chromatic scale)


// Initialize audio context
async function initializeAudio() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Resume audio context if it's suspended (required by modern browsers)
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }
        
        isAudioEnabled = true;
        console.log('Audio context initialized successfully');
        console.log('Audio context state:', audioContext.state);
        console.log('Sample rate:', audioContext.sampleRate);
        return true;
    } catch (error) {
        console.error('Failed to initialize audio context:', error);
        return false;
    }
}

// Play a musical note
function playNote(frequency) {
    if (!audioContext || !isAudioEnabled) {
        console.warn('Audio not initialized');
        return;
    }
    
    if (audioContext.state !== 'running') {
        console.warn('Audio context not running, state:', audioContext.state);
        return;
    }
    
    try {
        console.log(`Attempting to play note: ${frequency}Hz`);
        
        // Create oscillator for tone generation
        const oscillator = audioContext.createOscillator();
        
        // Create gain node for volume control and fade effects
        const gainNode = audioContext.createGain();
        
        // Configure oscillator
        oscillator.type = 'sine'; // Smooth sine wave
        oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
        
        // Configure gain for fade-in/fade-out (increased volume)
        const now = audioContext.currentTime;
        const duration = 0.5; // Note duration in seconds
        
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.3, now + 0.01); // Quick fade-in to 30% volume
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration); // Fade-out
        
        // Connect audio nodes
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Start and stop the oscillator
        oscillator.start(now);
        oscillator.stop(now + duration);
        
        console.log(`Successfully started oscillator for ${frequency}Hz`);
        
        // Add event listeners for debugging
        oscillator.onended = () => {
            console.log(`Oscillator ended for ${frequency}Hz`);
        };
        
    } catch (error) {
        console.error('Error playing note:', error);
    }
}

// Play note by name
function playNoteByName(noteName) {
    const frequency = noteFrequencies[noteName];
    if (frequency) {
        playNote(frequency);
    } else {
        console.warn(`Unknown note: ${noteName}`);
    }
}

// Draw musical scale UI
function drawMusicalScale() {
    const regionHeight = canvas.height / 12; // 12 regions for chromatic scale
    
    // Set styling for scale UI
    ctx.save();
    
    // Draw note regions and labels
    for (let i = 0; i < notes.length; i++) {
        const y = i * regionHeight;
        const centerY = y + regionHeight / 2;
        const note = notes[i];
        
        // Alternate background colors for better visibility
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.05)';
        ctx.fillRect(0, y, canvas.width, regionHeight);
        
        // Draw horizontal line separating regions
        if (i > 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
        
        // All notes in white with responsive styling
        ctx.fillStyle = 'white';
        const fontSize = Math.max(14, Math.min(28, canvas.width / 15)); // Responsive font size based on actual canvas width
        ctx.font = `bold ${fontSize}px Arial`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const padding = Math.max(15, canvas.width * 0.03); // Responsive padding
        ctx.fillText(note, padding, centerY);
        
        // Draw note name on right side too
        ctx.textAlign = 'right';
        ctx.fillText(note, canvas.width - padding, centerY);
    }
    
    // Draw outer border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, canvas.width, canvas.height);
    
    ctx.restore();
}

// Get which note region a Y coordinate falls into
function getNoteFromY(normalizedY) {
    // normalizedY is from 0.0 (top) to 1.0 (bottom)
    const regionIndex = Math.floor(normalizedY * 12);
    const clampedIndex = Math.max(0, Math.min(11, regionIndex));
    return notes[clampedIndex];
}

// MediaPipe Hands callback function
function onResults(results) {
    // Clear the canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw the video frame
    ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
    
    // Draw musical scale UI overlay
    drawMusicalScale();
    
    // Process hand detection results
    if (results.multiHandLandmarks) {
        console.log('Hands detected:', results.multiHandLandmarks.length);
        
        // Draw hand landmarks and connections
        for (const landmarks of results.multiHandLandmarks) {
            // Draw hand connections (skeleton)
            window.drawConnectors(ctx, landmarks, window.HAND_CONNECTIONS, {
                color: '#00FF00', 
                lineWidth: 3
            });
            
            // Draw all landmarks
            window.drawLandmarks(ctx, landmarks, {
                color: '#FF0000', 
                lineWidth: 2,
                radius: 3
            });
            
            // Track index finger tip (landmark 8) for virtual instrument
            const indexTip = landmarks[8];
            if (indexTip) {
                const x = indexTip.x * canvas.width;
                const y = indexTip.y * canvas.height;
                
                // Draw large circle for index finger tip
                ctx.save();
                ctx.fillStyle = '#FFD700'; // Gold color
                ctx.beginPath();
                ctx.arc(x, y, 8, 0, 2 * Math.PI);
                ctx.fill();
                
                // Draw outline
                ctx.strokeStyle = '#000000';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
                
                // VIRTUAL INSTRUMENT LOGIC
                // Map finger position to note
                const detectedNote = getNoteFromY(indexTip.y);
                
                // Check if we've moved to a different note region
                const currentTime = Date.now();
                if (detectedNote !== currentNote && (currentTime - lastNoteTime) > NOTE_DEBOUNCE_MS) {
                    console.log(`Note change detected: ${currentNote} → ${detectedNote}`);
                    
                    // Update current note and timestamp
                    currentNote = detectedNote;
                    lastNoteTime = currentTime;
                    
                    // Play the new note (only if audio is enabled)
                    if (isAudioEnabled && audioContext) {
                        playNoteByName(detectedNote);
                        console.log(`🎵 Playing note: ${detectedNote}`);
                    }
                }
                
                // Store finger position for smooth tracking
                lastFingerY = indexTip.y;
                
                // Draw current note indicator with enhanced styling
                ctx.save();
                
                // Draw note region highlight
                const regionHeight = canvas.height / 12;
                const regionIndex = notes.indexOf(detectedNote);
                const regionY = regionIndex * regionHeight;
                
                // Highlight current region
                ctx.fillStyle = 'rgba(255, 215, 0, 0.2)';
                ctx.fillRect(0, regionY, canvas.width, regionHeight);
                
                // Draw note indicator near finger with responsive sizing
                ctx.fillStyle = 'rgba(255, 215, 0, 0.9)';
                const indicatorFontSize = Math.max(18, Math.min(30, canvas.width / 15));
                ctx.font = `bold ${indicatorFontSize}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText(`♪ ${detectedNote}`, x, y + 15);
                
                // Draw note frequency info
                ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
                const freqFontSize = Math.max(12, Math.min(16, canvas.width / 25));
                ctx.font = `${freqFontSize}px Arial`;
                ctx.fillText(`${noteFrequencies[detectedNote]}Hz`, x, y + 15 + indicatorFontSize + 5);
                
                ctx.restore();
            }
        }
    } else {
        // No hands detected - reset current note
        if (currentNote !== null) {
            console.log('No hands detected, resetting current note');
            currentNote = null;
            lastFingerY = null;
        }
    }
}

// Initialize MediaPipe Hands
function initializeHands() {
    console.log('Initializing MediaPipe Hands...');
    
    hands = new window.Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });
    
    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });
    
    hands.onResults(onResults);
    
    console.log('MediaPipe Hands initialized');
}

// Initialize MediaPipe Camera
function initializeCamera() {
    console.log('Initializing MediaPipe Camera...');
    
    camera = new window.Camera(video, {
        onFrame: async () => {
            await hands.send({image: video});
        }
        // Let MediaPipe use the camera's native resolution
    });
    
    // Set up canvas after camera starts and we know video dimensions
    video.addEventListener('loadedmetadata', () => {
        console.log(`Video loaded: ${video.videoWidth}x${video.videoHeight}`);
        setupResponsiveCanvas(video.videoWidth, video.videoHeight);
    });
    
    camera.start();
    console.log('MediaPipe Camera started');
}

// Handle start button click
async function handleStartClick() {
    const startButton = document.getElementById('startButton');
    
    try {
        startButton.textContent = '🎵 Starting...';
        startButton.disabled = true;
        
        // Initialize audio first (requires user interaction)
        const audioInitialized = await initializeAudio();
        
        if (audioInitialized) {
            console.log('Audio initialized, testing sound...');
            
            // Show test button
            const testAudioButton = document.getElementById('testAudioButton');
            testAudioButton.style.display = 'inline-block';
            
            // Test audio with a C note immediately
            setTimeout(() => {
                playNoteByName('C');
            }, 100);
            
            // Wait for MediaPipe scripts to load, then initialize
            if (typeof window.Hands !== 'undefined' && typeof window.Camera !== 'undefined') {
                init();
                startButton.style.display = 'none';
            } else {
                setTimeout(() => {
                    init();
                    startButton.style.display = 'none';
                }, 1000);
            }
            
        } else {
            startButton.textContent = '🎵 Start Virtual Instrument';
            startButton.disabled = false;
            alert('Failed to initialize audio. Please try again.');
        }
    } catch (error) {
        console.error('Error in handleStartClick:', error);
        startButton.textContent = '🎵 Start Virtual Instrument';
        startButton.disabled = false;
        alert('Failed to start application. Please try again.');
    }
}

// Initialize the application
async function init() {
    console.log('Initializing application...');
    
    try {
        // Check if MediaPipe is available
        if (typeof window.Hands === 'undefined' || typeof window.Camera === 'undefined') {
            throw new Error('MediaPipe libraries not loaded');
        }
        
        // Initialize MediaPipe Hands
        initializeHands();
        
        // Initialize MediaPipe Camera (this will handle camera access)
        initializeCamera();
        
        console.log('Application initialized successfully');
        
        // Show ready status
        const statusIndicator = document.getElementById('statusIndicator');
        const instructionText = document.getElementById('instructionText');
        
        if (statusIndicator && instructionText) {
            instructionText.style.display = 'none';
            statusIndicator.style.display = 'block';
        }
        
    } catch (error) {
        console.error('Error initializing application:', error);
        
        // Display error message on canvas
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('Initialization failed', canvas.width / 2, canvas.height / 2 - 20);
        ctx.fillText('Please refresh the page', canvas.width / 2, canvas.height / 2 + 20);
    }
}

// Test audio function
function testAudio() {
    console.log('Testing chromatic scale audio...');
    const testNotes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    
    testNotes.forEach((note, index) => {
        setTimeout(() => {
            console.log(`Playing test note: ${note}`);
            playNoteByName(note);
        }, index * 150);
    });
}

// Start the application when the page loads
window.addEventListener('load', () => {
    console.log('Page loaded, setting up buttons...');
    
    // Set up responsive canvas immediately
    setupResponsiveCanvas();
    
    const startButton = document.getElementById('startButton');
    const testAudioButton = document.getElementById('testAudioButton');
    
    startButton.addEventListener('click', handleStartClick);
    testAudioButton.addEventListener('click', testAudio);
});