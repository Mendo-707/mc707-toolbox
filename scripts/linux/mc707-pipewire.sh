#!/usr/bin/env bash
# Splits the MC-707's 20-channel USB input into ten stereo inputs on Linux (PipeWire), so the
# Toolbox can record each track. Chromium, and so the Toolbox, only gets the first two channels
# (the master mix) of a 20-channel input from PipeWire; stereo inputs come through whole.
#
#   ./mc707-pipewire.sh install     add the inputs MC707_Mix, MC707_Track_1 … 8 and MC707_Ext_In
#   ./mc707-pipewire.sh status      list them
#   ./mc707-pipewire.sh uninstall   take them away again
#
# Needs PipeWire with pipewire-pulse (pactl). Turn the MC-707 on, connect it by USB and choose the
# "Pro Audio" profile for it in your sound settings before installing. In the Toolbox, press
# Refresh devices: each track picks its own input by itself, using channels 1–2 of that input.
set -euo pipefail

CONF_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/pipewire/pipewire-pulse.conf.d"
CONF="$CONF_DIR/80-mc707-inputs.conf"
NAMES=(Mix Track_1 Track_2 Track_3 Track_4 Track_5 Track_6 Track_7 Track_8 Ext_In)

need() { command -v "$1" >/dev/null || { echo "Needs $1 (install pipewire-pulse / pulseaudio-utils)." >&2; exit 1; }; }

find_source() {
  pactl list short sources | awk '$2 ~ /^alsa_input\.usb-Roland_MC-707/ && $2 ~ /pro-input/ { print $2; exit }'
}

restart() {
  echo "Restarting pipewire-pulse (sound stops for a moment)…"
  systemctl --user restart pipewire-pulse.service
}

status() {
  local n=0 name
  for name in "${NAMES[@]}"; do
    if pactl list short sources | awk -v s="mc707_${name,,}" '$2 == s { f = 1 } END { exit !f }'; then
      echo "  ok       MC707_$name"; n=$((n + 1))
    else
      echo "  missing  MC707_$name"
    fi
  done
  echo "$n of ${#NAMES[@]} inputs found."
  [ -f "$CONF" ] && echo "Settings file: $CONF"
  [ "$n" -eq "${#NAMES[@]}" ]
}

install() {
  local src
  src="$(find_source)"
  if [ -z "$src" ]; then
    echo "No MC-707 20-channel input found. Turn it on, connect it and choose the Pro Audio profile." >&2
    exit 1
  fi
  echo "Using $src"
  mkdir -p "$CONF_DIR"
  {
    echo "# Written by mc707-pipewire.sh from MC707 / 101 Toolbox. MC-707 USB channels 1-2 are the"
    echo "# mix (aux0, aux1), 3-4 track 1 (aux2, aux3) … 17-18 track 8, 19-20 the external input."
    echo "pulse.cmd = ["
    local i a
    for i in "${!NAMES[@]}"; do
      a=$((i * 2))
      echo "  { cmd = \"load-module\" args = \"module-remap-source master=$src source_name=mc707_${NAMES[$i],,} source_properties=device.description=MC707_${NAMES[$i]} master_channel_map=aux$a,aux$((a + 1)) channel_map=front-left,front-right remix=no\" flags = [ \"nofail\" ] }"
    done
    echo "]"
  } >"$CONF"
  restart
  for _ in 1 2 3 4 5 6 7 8 9 10; do status >/dev/null && break; sleep 1; done
  status
}

uninstall() {
  if [ ! -f "$CONF" ]; then echo "Nothing to remove."; exit 0; fi
  rm -f "$CONF"
  restart
  echo "Removed."
}

need pactl
case "${1:-}" in
  install) install ;;
  status) status ;;
  uninstall) uninstall ;;
  *) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
