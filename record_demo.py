import os
import sys
import time
import subprocess
import urllib.request
import webbrowser

# ─────────────────────────────────────────────
# Auto-install all required dependencies
# ─────────────────────────────────────────────
def install_deps():
    pkgs = []
    try:
        import PIL
    except ImportError:
        pkgs.append("pillow")
    try:
        import numpy
    except ImportError:
        pkgs.append("numpy")
    try:
        import cv2
    except ImportError:
        pkgs.append("opencv-python")
    try:
        import moviepy
    except ImportError:
        pkgs.append("moviepy==1.0.3")
    if pkgs:
        print("Installing: " + ", ".join(pkgs))
        subprocess.check_call([sys.executable, "-m", "pip", "install"] + pkgs, stdout=subprocess.DEVNULL)

install_deps()

from PIL import Image, ImageGrab, ImageDraw, ImageFont
import numpy as np

try:
    from moviepy.editor import ImageSequenceClip, AudioFileClip, CompositeAudioClip
except Exception:
    try:
        from moviepy import ImageSequenceClip, AudioFileClip
    except Exception:
        from moviepy.video.io.ImageSequenceClip import ImageSequenceClip
        from moviepy.audio.io.AudioFileClip import AudioFileClip

# ─────────────────────────────────────────────
# Settings
# ─────────────────────────────────────────────
FPS = 15          # Higher FPS for smoother video
DURATION = 62     # Total recording seconds (matches 7-step tour timing)
TOTAL_FRAMES = FPS * DURATION
OUTPUT_PATH = "mindfulagent_demo.mp4"

# Multiple fallback audio URLs (royalty-free ambient music)
AUDIO_CANDIDATES = [
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    "https://assets.mixkit.co/music/preview/mixkit-serene-view-10705.mp3",
    "https://www.bensound.com/bensound-music/bensound-relaxing.mp3",
]
AUDIO_PATH = "ambient.mp3"

# ─────────────────────────────────────────────
# Captions keyed to tour step timing (seconds)
# Step 1 (0-7s):   Problem Statement
# Step 2 (7-13s):  Calm Breathing Widget
# Step 3 (13-24s): Coping Lookup Query
# Step 4 (24-37s): Sleep-Mood Correlation Query
# Step 5 (37-48s): Wellness Insights Dashboard
# Step 6 (48-55s): SQL Developer Studio
# Step 7 (55-62s): Wrap-up
# ─────────────────────────────────────────────
CAPTIONS = [
    (0,  7,  "PROBLEM: Personal wellness data (mood logs, journals, anxiety triggers) must NEVER leave your device"),
    (7,  13, "CALM BREATHING: Box breathing guide activates instantly — inhale, hold, exhale, hold"),
    (13, 24, "VERSATILITY 1: Natural language query -> SQL-RAG -> empathetic coping strategy steps"),
    (24, 37, "VERSATILITY 2: Cross-table correlation query — Am I happier on days I sleep more?"),
    (37, 48, "WELLNESS INSIGHTS: SVG area gradient charts, sleep vs mood gauges, gratitude card feed"),
    (48, 55, "SQL STUDIO: Write raw SQL directly against your local JSONL files — zero cloud exposure"),
    (55, 62, "MindfulAgent — Fully local. Fully private. Powered by Coral x Gemini."),
]

def get_caption(seconds):
    for start, end, text in CAPTIONS:
        if start <= seconds < end:
            return text
    return "MindfulAgent — Your Private Wellness Companion"

# ─────────────────────────────────────────────
# Download ambient music with fallbacks
# ─────────────────────────────────────────────
def download_music():
    if os.path.exists(AUDIO_PATH) and os.path.getsize(AUDIO_PATH) > 10000:
        print("Ambient music already present.")
        return
    opener = urllib.request.build_opener()
    opener.addheaders = [('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')]
    urllib.request.install_opener(opener)
    for url in AUDIO_CANDIDATES:
        try:
            print(f"Downloading music from: {url}")
            urllib.request.urlretrieve(url, AUDIO_PATH)
            if os.path.getsize(AUDIO_PATH) > 10000:
                print("Music downloaded successfully.")
                return
        except Exception as e:
            print(f"  Failed ({e}), trying next...")
    print("Warning: Could not download music. Video will be silent.")

# ─────────────────────────────────────────────
# Draw a styled caption overlay onto a frame
# ─────────────────────────────────────────────
def draw_caption(img, caption_text, seconds):
    w, h = img.size

    # --- Gradient top bar with app branding ---
    top_bar_h = 52
    top_overlay = Image.new('RGBA', img.size, (0, 0, 0, 0))
    top_draw = ImageDraw.Draw(top_overlay)
    # Deep rose gradient bar (simulate with solid)
    top_draw.rectangle([0, 0, w, top_bar_h], fill=(74, 14, 23, 210))
    img = Image.alpha_composite(img.convert('RGBA'), top_overlay)
    top_draw2 = ImageDraw.Draw(img)

    try:
        font_brand = ImageFont.truetype("arialbd.ttf", 22)
        font_sub = ImageFont.truetype("arial.ttf", 14)
    except IOError:
        font_brand = ImageFont.load_default()
        font_sub = font_brand

    top_draw2.text((20, 10), "🌿 MindfulAgent", fill=(255, 200, 210), font=font_brand)
    top_draw2.text((20, 34), "Coral x Gemini  |  100% Local  |  Privacy-First Wellness AI", fill=(200, 160, 170), font=font_sub)

    # --- Timer indicator top-right ---
    timer_text = f"{int(seconds)}s / {DURATION}s"
    top_draw2.text((w - 100, 18), timer_text, fill=(255, 180, 190), font=font_sub)

    # --- Bottom caption banner ---
    banner_h = 80
    bottom_overlay = Image.new('RGBA', img.size, (0, 0, 0, 0))
    bot_draw = ImageDraw.Draw(bottom_overlay)
    bot_draw.rectangle([0, h - banner_h, w, h], fill=(30, 5, 15, 235))
    img = Image.alpha_composite(img, bottom_overlay)

    final_draw = ImageDraw.Draw(img)

    try:
        font_cap = ImageFont.truetype("arial.ttf", 24)
    except IOError:
        font_cap = ImageFont.load_default()

    # Wrap caption if too long
    words = caption_text.split()
    lines = []
    line = ""
    max_chars = 85
    for word in words:
        if len(line) + len(word) + 1 <= max_chars:
            line += (" " if line else "") + word
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)

    total_text_h = len(lines) * 30
    start_y = h - banner_h + (banner_h - total_text_h) // 2

    for i, ln in enumerate(lines):
        try:
            text_w = final_draw.textlength(ln, font=font_cap)
        except Exception:
            text_w = len(ln) * 12
        text_x = (w - text_w) // 2
        # Shadow
        final_draw.text((text_x + 1, start_y + i * 30 + 1), ln, fill=(80, 0, 20), font=font_cap)
        # Main text
        final_draw.text((text_x, start_y + i * 30), ln, fill=(255, 220, 228), font=font_cap)

    return img.convert('RGB')

# ─────────────────────────────────────────────
# Main execution
# ─────────────────────────────────────────────
print("=" * 60)
print("  MindfulAgent  --  Demo Recording Engine")
print("=" * 60)

download_music()

print("\nOpening tour in browser...")
webbrowser.open("http://localhost:5173/?tour=true")
print("Waiting 3s for browser to load and focus the tour...")
time.sleep(3)

print(f"\n[REC] Recording {DURATION}s at {FPS}fps ({TOTAL_FRAMES} frames)...")

frames = []
frame_interval = 1.0 / FPS

for step in range(TOTAL_FRAMES):
    t0 = time.time()

    img = ImageGrab.grab()
    seconds = step / FPS
    caption = get_caption(seconds)
    img_annotated = draw_caption(img, caption, seconds)
    frames.append(np.array(img_annotated))

    elapsed = time.time() - t0
    wait = frame_interval - elapsed
    if wait > 0:
        time.sleep(wait)

    if (step + 1) % (FPS * 5) == 0:
        pct = int((step + 1) / TOTAL_FRAMES * 100)
        print(f"  {int((step + 1) / FPS)}s recorded  ({pct}%)")

print("\n[COMPILE] Building video from frames...")
clip = ImageSequenceClip(frames, fps=FPS)

if os.path.exists(AUDIO_PATH) and os.path.getsize(AUDIO_PATH) > 10000:
    try:
        audio = AudioFileClip(AUDIO_PATH)
        # Trim to DURATION — try both moviepy v1 and v2 APIs
        try:
            audio = audio.subclipped(0, min(DURATION, audio.duration))
        except AttributeError:
            audio = audio.subclip(0, min(DURATION, audio.duration))
        # Fade out last 4 seconds
        try:
            audio = audio.audio_fadeout(4)
        except Exception:
            pass
        # Attach audio to clip
        try:
            clip = clip.with_audio(audio)
        except AttributeError:
            clip = clip.set_audio(audio)
        print("  Music mixed in successfully.")
    except Exception as e:
        print(f"  Warning: Could not mix audio: {e}")

clip.write_videofile(OUTPUT_PATH, codec="libx264", audio_codec="aac", fps=FPS, logger=None)

abs_path = os.path.abspath(OUTPUT_PATH)
size_mb = os.path.getsize(abs_path) / (1024 * 1024)
print(f"\n[DONE] Video saved: {abs_path}")
print(f"       Size: {size_mb:.1f} MB  |  Duration: {DURATION}s  |  FPS: {FPS}")
