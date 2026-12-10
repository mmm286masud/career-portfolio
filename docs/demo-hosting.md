# Hosting the demos

The portfolio and the Bench & Bolt browser demo run on GitHub Pages. The group demo uses its existing sample accounts and stores fictional repair records in the current browser. The demo checkout uses a test card and does not process payments.

Family Sudoku needs a Python host because its Flask server signs users in, validates boards, and stores results in SQLite. PythonAnywhere is a fit for a classroom demo because it offers one free Python web app and persistent account storage. Free web apps expire if not renewed, so check the date in the Web tab before a presentation.

## Publish Family Sudoku on PythonAnywhere

1. Sign in to a PythonAnywhere account. In a Bash console, run:

   ```bash
   git clone https://github.com/mmm286masud/family-sudoku.git ~/family-sudoku
   python3.12 -m venv ~/sudoku-venv
   ~/sudoku-venv/bin/python -m pip install -r ~/family-sudoku/requirements.txt
   umask 077
   mkdir -p ~/.config/family-sudoku
   test -s ~/.config/family-sudoku/secret-key || ~/sudoku-venv/bin/python -c 'import secrets; print(secrets.token_hex(32))' > ~/.config/family-sudoku/secret-key
   ```

2. In **Web**, add an app using **Manual configuration** and select Python 3.12. Set the virtualenv path to `/home/YOUR_USERNAME/sudoku-venv`.
3. Open the app's WSGI configuration file and replace its contents with:

   ```python
   import os
   import sys
   from pathlib import Path

   home = Path.home()
   sys.path.insert(0, str(home / "family-sudoku"))
   os.environ["SECRET_KEY"] = (home / ".config/family-sudoku/secret-key").read_text().strip()
   os.environ["PRODUCTION"] = "1"

   from app import app as application
   ```

4. Reload the web app and open its HTTPS URL. The app creates a fresh SQLite database inside the clone. Keep that database and the secret-key file on the server across reloads; use Git pull to update the code.
5. Register a fictional demo account, solve the tutorial, and save the result. Sign out and back in, then check **My Game History**. Reload the web app from the control panel and confirm the same result is still there. Once verified, add the HTTPS URL next to the Family Sudoku source link in the portfolio.

[PythonAnywhere free account features](https://help.pythonanywhere.com/pages/FreeAccountsFeatures) · [Creating a web app](https://help.pythonanywhere.com/pages/WebAppBasics)

## Bench & Bolt Flask backend

The linked browser demo covers the public walkthrough. The Flask repository is separately runnable with the [group setup instructions](https://github.com/mmm286masud/group-project-IS218#installation). The backend exposes a shared repair queue. For a server-backed demo, use a separate access-controlled app with a fresh SQLite database and fictional records.
