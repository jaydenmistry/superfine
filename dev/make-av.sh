#!/bin/bash
# Runs inside the Jellyfin image (see start.sh). Turns each backdrop into a long, tiny video and
# makes a few tones for the album. Ten seconds are encoded, then looped without re-encoding.
set -euo pipefail
FF="nice -n 15 /usr/lib/jellyfin-ffmpeg/ffmpeg -nostdin -y -loglevel error"
export FF

clip() { # image, minutes, output
  [ -f "$3" ] && return
  local part; part="$(mktemp -d)/part.webm"
  # Ten still frames at 1 fps. Smoothing the grain keeps an hour of video under a few MB.
  $FF -loop 1 -framerate 1 -t 10 -i "$1" -f lavfi -t 10 -i "sine=frequency=110:sample_rate=48000" \
    -vf "scale=960:540,hqdn3d=8:8,format=yuv420p" -c:v libvpx -deadline realtime -cpu-used 16 -threads 1 \
    -b:v 90k -maxrate 90k -bufsize 400k -g 10 -af "volume=0.02" -c:a libopus -b:a 8k "$part"
  $FF -stream_loop "$(($2 * 6 - 1))" -i "$part" -c copy "$3"
}
export -f clip

cd /media
{
  for d in movies/*/; do printf '%s\0%s\0%s\0' "${d}backdrop.jpg" "$(cat "${d}minutes.txt")" "${d}$(basename "$d").webm"; done
  for t in shows/*/*/*-thumb.jpg; do printf '%s\0%s\0%s\0' "$t" 46 "${t%-thumb.jpg}.webm"; done
} | xargs -0 -n 3 -P 6 bash -c 'clip "$@"' _

n=0
while read -r title; do
  n=$((n + 1)); out="music/Night Ferry/Low Tide/0$n - $title.ogg"
  [ -f "$out" ] || $FF -f lavfi -i "sine=frequency=$((110 + n * 22)):duration=$((150 + n * 17))" -af "volume=0.05" -c:a libopus -b:a 24k \
    -metadata title="$title" -metadata artist="Night Ferry" -metadata album_artist="Night Ferry" \
    -metadata album="Low Tide" -metadata track="$n" -metadata date=2025 -metadata genre="Ambient" "$out" </dev/null
done < "music/Night Ferry/Low Tide/tracks.txt"
