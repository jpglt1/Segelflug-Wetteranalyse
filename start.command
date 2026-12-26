#!/bin/zsh
# Doppelklick im Finder startet die App auf diesem Mac. Beenden: ctrl+C oder Fenster schließen.
cd "${0:A:h}" || exit 1
if ! cmp -s daten/requirements.txt .venv/installiert.txt; then
  echo "Pakete werden eingerichtet, das dauert beim ersten Mal ein paar Minuten."
  python3 -m venv .venv && .venv/bin/python -m pip install -q --disable-pip-version-check -r daten/requirements.txt && cp daten/requirements.txt .venv/installiert.txt \
    || { echo "Einrichten fehlgeschlagen. Nötig sind Python ab 3.12 und eine Internetverbindung."; exit 1; }
fi
exec .venv/bin/python start.py "$@"
