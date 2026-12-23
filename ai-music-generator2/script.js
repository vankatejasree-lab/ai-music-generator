
const genre = document.getElementById("genre");
const tempo = document.getElementById("tempo");
const lengthSelect = document.getElementById("length");
const notesArea = document.getElementById("notes");
const visualizer = document.getElementById("visualizer");
const message = document.getElementById("message");

let melody = [];
let audioContext = null;
let activeOscillators = [];
let isPlaying = false;
let playbackToken = 0;

// Musical notes and their frequencies.
const scales = {
    classical: [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88],
    jazz: [261.63, 311.13, 349.23, 369.99, 392.00, 466.16, 523.25],
    ambient: [261.63, 329.63, 392.00, 440.00, 523.25, 587.33],
    pop: [261.63, 293.66, 349.23, 392.00, 440.00, 523.25, 587.33]
};

const noteNames = [
    "C4", "D4", "E4", "F4", "G4", "A4", "B4",
    "C5", "D5", "E5", "F5", "G5", "A5", "B5"
];

tempo.addEventListener("input", function () {
    document.getElementById("tempoValue").textContent = tempo.value;
});

// Generate a new melody.
document.getElementById("generateBtn").addEventListener("click", function () {
    stopMusic();

    const scale = scales[genre.value];
    const length = Number(lengthSelect.value);

    melody = [];

    let previousIndex = -1;

    for (let i = 0; i < length; i++) {
        let index = Math.floor(Math.random() * scale.length);

        // Avoid too many identical notes in a row.
        if (scale.length > 1 && index === previousIndex) {
            index = (index + 1) % scale.length;
        }

        previousIndex = index;

        melody.push({
            frequency: scale[index],
            name: noteNames[index] || "C5"
        });
    }

    displayMelody();

    message.textContent =
        `✨ Generated ${melody.length} notes in ${genre.value} style!`;
});

// Display notes and visual bars.
function displayMelody() {
    notesArea.innerHTML = "";
    visualizer.innerHTML = "";

    melody.forEach((note, index) => {
        const chip = document.createElement("span");
        chip.className = "note";
        chip.textContent = note.name;
        notesArea.appendChild(chip);

        const bar = document.createElement("div");
        bar.className = "bar";

        const height = 25 + (note.frequency / 600) * 85;
        bar.style.height = `${height}%`;
        visualizer.appendChild(bar);
    });
}

// Stop any currently playing notes.
function stopMusic() {
    playbackToken++;

    activeOscillators.forEach(oscillator => {
        try {
            oscillator.stop();
        } catch (error) {
            // The oscillator may already have stopped.
        }
    });

    activeOscillators = [];
    isPlaying = false;
}

// Play generated music.
document.getElementById("playBtn").addEventListener("click", async function () {
    if (melody.length === 0) {
        message.textContent = "Please generate a melody first!";
        return;
    }

    stopMusic();

    const token = playbackToken;
    isPlaying = true;

    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();

        await audioContext.resume();

        const beatDuration = 60 / Number(tempo.value);

        for (let i = 0; i < melody.length; i++) {
            if (!isPlaying || token !== playbackToken) break;

            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();

            oscillator.type = genre.value === "jazz" ? "triangle" : "sine";
            oscillator.frequency.value = melody[i].frequency;

            const startTime = audioContext.currentTime;
            const duration = beatDuration * 0.8;

            gain.gain.setValueAtTime(0.0001, startTime);
            gain.gain.exponentialRampToValueAtTime(0.15, startTime + 0.03);
            gain.gain.setTargetAtTime(0.0001, startTime + duration * 0.65, 0.06);

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            activeOscillators.push(oscillator);

            oscillator.start(startTime);
            oscillator.stop(startTime + duration);

            oscillator.onended = function () {
                activeOscillators = activeOscillators.filter(
                    item => item !== oscillator
                );
            };

            await new Promise(resolve => setTimeout(resolve, beatDuration * 1000));
        }

        if (token === playbackToken) {
            isPlaying = false;
            message.textContent = "🎵 Melody playback finished!";
        }
    } catch (error) {
        isPlaying = false;
        message.textContent = "Audio could not play. Please try again.";
    }
});

// Stop button.
document.getElementById("stopBtn").addEventListener("click", function () {
    stopMusic();
    message.textContent = "⏹ Music stopped.";
});

// Create and download a WAV audio file.
document.getElementById("downloadBtn").addEventListener("click", async function () {
    if (melody.length === 0) {
        message.textContent = "Generate a melody before downloading.";
        return;
    }

    const button = document.getElementById("downloadBtn");
    button.disabled = true;
    button.textContent = "Creating WAV...";

    try {
        const sampleRate = 44100;
        const beatDuration = 60 / Number(tempo.value);
        const noteDuration = beatDuration * 0.8;
        const totalDuration = melody.length * beatDuration;

        const offline = new OfflineAudioContext(
            1,
            Math.ceil(sampleRate * totalDuration),
            sampleRate
        );

        melody.forEach((note, index) => {
            const oscillator = offline.createOscillator();
            const gain = offline.createGain();

            const start = index * beatDuration;
            const end = start + noteDuration;

            oscillator.type = "sine";
            oscillator.frequency.value = note.frequency;

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.15, start + 0.03);
            gain.gain.setTargetAtTime(0.0001, start + noteDuration * 0.65, 0.06);

            oscillator.connect(gain);
            gain.connect(offline.destination);

            oscillator.start(start);
            oscillator.stop(end);
        });

        const renderedBuffer = await offline.startRendering();
        const wavBlob = audioBufferToWav(renderedBuffer);
        const url = URL.createObjectURL(wavBlob);

        const link = document.createElement("a");
        link.href = url;
        link.download = "my-generated-melody.wav";
        link.click();

        URL.revokeObjectURL(url);
        message.textContent = "⬇ Your WAV file has been downloaded!";
    } catch (error) {
        message.textContent = "Could not create the WAV file. Please try again.";
    } finally {
        button.disabled = false;
        button.textContent = "⬇ Download WAV";
    }
});

// Convert an audio buffer to a standard PCM WAV file.
function audioBufferToWav(buffer) {
    const channel = buffer.getChannelData(0);
    const bytesPerSample = 2;
    const dataSize = channel.length * bytesPerSample;

    const wavBuffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wavBuffer);

    function writeString(offset, text) {
        for (let i = 0; i < text.length; i++) {
            view.setUint8(offset + i, text.charCodeAt(i));
        }
    }

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, buffer.sampleRate, true);
    view.setUint32(28, buffer.sampleRate * bytesPerSample, true);
    view.setUint16(32, bytesPerSample, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    for (let i = 0; i < channel.length; i++) {
        const sample = Math.max(-1, Math.min(1, channel[i]));
        const pcm = sample < 0 ? sample * 32768 : sample * 32767;
        view.setInt16(44 + i * 2, pcm, true);
    }

    return new Blob([wavBuffer], { type: "audio/wav" });
}
