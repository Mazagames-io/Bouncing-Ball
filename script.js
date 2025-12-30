// Canvas and context
const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d');

// Control elements
const gravitySlider = document.getElementById('gravity');
const ballSizeSlider = document.getElementById('ballSize');
const ballCountSlider = document.getElementById('ballCount');
const exitAngleSlider = document.getElementById('exitAngle');
const energyLossCheckbox = document.getElementById('energyLoss');
const gravityEnabledCheckbox = document.getElementById('gravityEnabled');
const speedBoostCheckbox = document.getElementById('speedBoost');
const ballMultiplyCheckbox = document.getElementById('ballMultiply');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');

// Display elements
const gravityValue = document.getElementById('gravityValue');
const ballSizeValue = document.getElementById('ballSizeValue');
const ballCountValue = document.getElementById('ballCountValue');
const exitAngleValue = document.getElementById('exitAngleValue');
const ballsRemainingDisplay = document.getElementById('ballsRemaining');
const ballsExitedDisplay = document.getElementById('ballsExited');
const statusDisplay = document.getElementById('status');
const completionMessage = document.getElementById('completionMessage');

// Simulation state
let balls = [];
let trails = [];
let isRunning = false;
let animationId = null;
let ballsExited = 0;

// Simulation parameters
let gravity = 0.5;
let ballRadius = 15;
let ballCount = 5;
let damping = 0.85; // Energy loss on bounce (15% loss per bounce for noticeable effect)

// Circle boundary parameters
let centerX, centerY, circleRadius;
let exitAngle = Math.PI / 4; // 45 degrees
let exitWidth = 0.3; // Width of the exit gap in radians (increased for easier exits)

// Audio context for bounce sounds
let audioContext;
let bounceBuffer;

// Initialize audio
function initAudio() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        createBounceSound();
    } catch (e) {
        console.log('Web Audio API not supported');
    }
}

// Create bounce sound using oscillator
function createBounceSound() {
    const sampleRate = audioContext.sampleRate;
    const duration = 0.1;
    const length = sampleRate * duration;
    bounceBuffer = audioContext.createBuffer(1, length, sampleRate);
    const data = bounceBuffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t * 20);
        const frequency = 300 + (200 * Math.exp(-t * 10));
        data[i] = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.3;
    }
}

// Play bounce sound with volume based on impact
function playBounceSound(velocity) {
    if (!audioContext || !bounceBuffer) return;

    const source = audioContext.createBufferSource();
    const gainNode = audioContext.createGain();

    source.buffer = bounceBuffer;
    const volume = Math.min(Math.abs(velocity) / 20, 1) * 0.5;
    gainNode.gain.value = volume;

    source.connect(gainNode);
    gainNode.connect(audioContext.destination);
    source.start();
}

// Ball class
class Ball {
    constructor(x, y, radius, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.radius = radius;
        this.color = color;
        this.active = true;
        this.trail = [];
    }

    update() {
        if (!this.active) return;

        // Apply gravity only if gravity mode is enabled
        if (gravityEnabledCheckbox.checked) {
            this.vy += gravity;
        }

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Add to trail
        this.trail.push({ x: this.x, y: this.y, alpha: 1 });
        if (this.trail.length > 30) {
            this.trail.shift();
        }

        // Check collision with circular boundary
        this.checkBoundaryCollision();
    }

    checkBoundaryCollision() {
        const dx = this.x - centerX;
        const dy = this.y - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Check if ball is at the boundary
        if (distance + this.radius >= circleRadius) {
            // Calculate angle of ball position
            let angle = Math.atan2(dy, dx);
            if (angle < 0) angle += 2 * Math.PI;

            // Check if ball is at the exit
            const exitStart = exitAngle - exitWidth / 2;
            const exitEnd = exitAngle + exitWidth / 2;

            if (angle >= exitStart && angle <= exitEnd) {
                // Ball exits
                this.active = false;
                ballsExited++;
                updateStats();
                return;
            }

            // Bounce off the boundary
            const normal = {
                x: dx / distance,
                y: dy / distance
            };

            // Calculate velocity magnitude
            const velocityMagnitude = Math.sqrt(this.vx * this.vx + this.vy * this.vy);

            // Reflect velocity
            const dotProduct = this.vx * normal.x + this.vy * normal.y;
            const dampingFactor = energyLossCheckbox.checked ? damping : 1.0;
            this.vx = (this.vx - 2 * dotProduct * normal.x) * dampingFactor;
            this.vy = (this.vy - 2 * dotProduct * normal.y) * dampingFactor;

            // Move ball back inside the circle
            const overlap = distance + this.radius - circleRadius;
            this.x -= normal.x * overlap;
            this.y -= normal.y * overlap;

            // Play bounce sound
            playBounceSound(velocityMagnitude);

            // Speed Boost: Gradually increase velocity by 10% on each collision
            if (speedBoostCheckbox.checked) {
                this.vx *= 1.1;
                this.vy *= 1.1;
            }

            // Ball Multiplication: Add one new ball on collision
            if (ballMultiplyCheckbox.checked) {
                // Create a single new ball at the same position with a slightly different angle
                const angle = Math.random() * Math.PI * 2;
                const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy) * 0.7;
                const newBall = new Ball(this.x, this.y, this.radius, getRandomColor());
                newBall.vx = Math.cos(angle) * speed;
                newBall.vy = Math.sin(angle) * speed;
                balls.push(newBall);
                updateStats();
            }
        }
    }

    draw() {
        if (!this.active) return;

        // Draw trail
        for (let i = 0; i < this.trail.length; i++) {
            const point = this.trail[i];
            const alpha = (i / this.trail.length) * point.alpha * 0.6;
            const size = (i / this.trail.length) * this.radius * 0.5;

            ctx.beginPath();
            ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
            ctx.fillStyle = this.color.replace('rgb', 'rgba').replace(')', `, ${alpha})`);
            ctx.fill();
        }

        // Draw ball with glow effect
        const gradient = ctx.createRadialGradient(
            this.x - this.radius * 0.3,
            this.y - this.radius * 0.3,
            0,
            this.x,
            this.y,
            this.radius
        );
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
        gradient.addColorStop(0.5, this.color);
        gradient.addColorStop(1, this.color.replace('rgb', 'rgba').replace(')', ', 0.8)'));

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        // Outer glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

// Generate random vibrant color
function getRandomColor() {
    const hue = Math.random() * 360;
    const saturation = 70 + Math.random() * 30;
    const lightness = 50 + Math.random() * 20;
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

// Convert HSL to RGB for alpha manipulation
function hslToRgb(h, s, l) {
    s /= 100;
    l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return `rgb(${Math.round(255 * f(0))}, ${Math.round(255 * f(8))}, ${Math.round(255 * f(4))})`;
}

// Initialize canvas size
function initCanvas() {
    const container = canvas.parentElement;
    const size = Math.min(container.clientWidth - 64, container.clientHeight - 64, 650);
    canvas.width = size;
    canvas.height = size;

    centerX = canvas.width / 2;
    centerY = canvas.height / 2;
    circleRadius = (Math.min(canvas.width, canvas.height) / 2) - 40;
}

// Draw circular boundary with exit
function drawBoundary() {
    // Draw main circle
    ctx.beginPath();
    ctx.arc(centerX, centerY, circleRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Draw exit gap highlight
    const exitStart = exitAngle - exitWidth / 2;
    const exitEnd = exitAngle + exitWidth / 2;

    ctx.beginPath();
    ctx.arc(centerX, centerY, circleRadius, exitStart, exitEnd);
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.9)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Draw exit indicator
    const exitX = centerX + Math.cos(exitAngle) * (circleRadius + 15);
    const exitY = centerY + Math.sin(exitAngle) * (circleRadius + 15);

    ctx.beginPath();
    ctx.arc(exitX, exitY, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.8)';
    ctx.fill();

    ctx.shadowBlur = 20;
    ctx.shadowColor = 'rgba(139, 92, 246, 0.8)';
    ctx.beginPath();
    ctx.arc(exitX, exitY, 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(139, 92, 246, 1)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Draw "EXIT" text
    ctx.font = 'bold 14px Inter';
    ctx.fillStyle = 'rgba(139, 92, 246, 1)';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', exitX, exitY - 20);
}

// Initialize balls
function initBalls() {
    balls = [];
    ballsExited = 0;

    for (let i = 0; i < ballCount; i++) {
        // Random position within a smaller circle to ensure balls start inside
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * (circleRadius * 0.5);
        const x = centerX + Math.cos(angle) * distance;
        const y = centerY + Math.sin(angle) * distance;

        const color = getRandomColor();
        balls.push(new Ball(x, y, ballRadius, color));
    }

    updateStats();
}

// Update statistics display
function updateStats() {
    const activeBalls = balls.filter(b => b.active).length;
    ballsRemainingDisplay.textContent = activeBalls;
    ballsExitedDisplay.textContent = ballsExited;

    if (activeBalls === 0 && balls.length > 0) {
        statusDisplay.textContent = 'Complete';
        statusDisplay.style.color = '#10b981';
        stopSimulation();
        showCompletionMessage();
    } else if (isRunning) {
        statusDisplay.textContent = 'Running';
        statusDisplay.style.color = '#6366f1';
    } else {
        statusDisplay.textContent = 'Ready';
        statusDisplay.style.color = '#94a3b8';
    }
}

// Show completion message
function showCompletionMessage() {
    completionMessage.classList.remove('hidden');
    setTimeout(() => {
        completionMessage.classList.add('hidden');
    }, 3000);
}

// Animation loop
function animate() {
    if (!isRunning) return;

    // Clear canvas with fade effect for trails
    ctx.fillStyle = 'rgba(10, 14, 39, 0.15)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw boundary
    drawBoundary();

    // Update and draw balls
    balls.forEach(ball => {
        ball.update();
        ball.draw();
    });

    animationId = requestAnimationFrame(animate);
}

// Start simulation
function startSimulation() {
    if (isRunning) return;

    if (balls.length === 0 || balls.every(b => !b.active)) {
        initBalls();
    }

    isRunning = true;
    updateStats();
    animate();
}

// Stop simulation
function stopSimulation() {
    isRunning = false;
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
    updateStats();
}

// Reset simulation
function resetSimulation() {
    stopSimulation();
    balls = [];
    ballsExited = 0;
    completionMessage.classList.add('hidden');

    // Clear canvas
    ctx.fillStyle = 'rgba(10, 14, 39, 1)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawBoundary();

    updateStats();
}

// Event listeners for controls
gravitySlider.addEventListener('input', (e) => {
    gravity = parseFloat(e.target.value);
    gravityValue.textContent = gravity.toFixed(1);
});

ballSizeSlider.addEventListener('input', (e) => {
    ballRadius = parseInt(e.target.value);
    ballSizeValue.textContent = ballRadius;
    if (!isRunning) {
        resetSimulation();
    }
});

ballCountSlider.addEventListener('input', (e) => {
    ballCount = parseInt(e.target.value);
    ballCountValue.textContent = ballCount;
    if (!isRunning) {
        resetSimulation();
    }
});

exitAngleSlider.addEventListener('input', (e) => {
    const degrees = parseInt(e.target.value);
    exitAngle = (degrees * Math.PI) / 180; // Convert to radians
    exitAngleValue.textContent = degrees + '°';
    if (!isRunning) {
        // Clear and redraw boundary with new exit position
        ctx.fillStyle = 'rgba(10, 14, 39, 1)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawBoundary();
    }
});

energyLossCheckbox.addEventListener('change', (e) => {
    // No action needed - the checkbox is checked in real-time during bounces
    console.log('Energy loss:', e.target.checked ? 'ON' : 'OFF');
});

gravityEnabledCheckbox.addEventListener('change', (e) => {
    // No action needed - the checkbox is checked in real-time during updates
    console.log('Gravity mode:', e.target.checked ? 'ON (gravity pull)' : 'OFF (straight lines)');
});

speedBoostCheckbox.addEventListener('change', (e) => {
    console.log('Speed Boost:', e.target.checked ? 'ON (+10% speed per collision)' : 'OFF');
});

ballMultiplyCheckbox.addEventListener('change', (e) => {
    console.log('Ball Multiplication:', e.target.checked ? 'ON (+1 ball per collision)' : 'OFF');
});

startBtn.addEventListener('click', startSimulation);
resetBtn.addEventListener('click', resetSimulation);

// Initialize on load
window.addEventListener('load', () => {
    initCanvas();
    initAudio();
    drawBoundary();
    updateStats();
});

// Handle window resize
window.addEventListener('resize', () => {
    const wasRunning = isRunning;
    stopSimulation();
    initCanvas();
    resetSimulation();
    if (wasRunning) {
        setTimeout(startSimulation, 100);
    }
});
