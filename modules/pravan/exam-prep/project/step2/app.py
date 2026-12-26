# app.py: step 2. The first Flask server. Data = a Python list of dictionaries.
from flask import Flask, render_template   # Flask = the server, render_template = fills a template

app = Flask(__name__)                      # create the application

# data in memory: lost when the server stops
persons = [
    {"nom": "Benali", "prenom": "Sara", "points": 15},
    {"nom": "Haddad", "prenom": "Ali", "points": 12},
]

@app.route("/")                            # route: the address "/" runs this function
def index():
    total = sum(p["points"] for p in persons)          # total of points
    # the template receives the list and the total, and builds the final HTML
    return render_template("index.html", persons=persons, total=total)

if __name__ == "__main__":
    app.run(port=5000, debug=True)         # the server listens on port 5000
