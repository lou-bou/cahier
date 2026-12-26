# app.py: step 3. Forms: add and delete a person. Data still in a Python list.
from flask import Flask, render_template, request, redirect   # request = data sent by the browser

app = Flask(__name__)

persons = [
    {"nom": "Benali", "prenom": "Sara", "points": 15},
    {"nom": "Haddad", "prenom": "Ali", "points": 12},
]

@app.route("/")
def index():
    total = sum(p["points"] for p in persons)
    return render_template("index.html", persons=persons, total=total)

@app.route("/formAdd")                      # GET: only shows the empty form
def form_add():
    return render_template("formAdd.html")

@app.route("/addPerson", methods=["POST"])  # POST: receives the filled form
def add_person():
    # request.form holds the fields, the keys are the name="" attributes of the inputs
    persons.append({
        "nom": request.form["nom"],
        "prenom": request.form["prenom"],
        "points": int(request.form["points"]),   # form values are always strings
    })
    return redirect("/")                    # send the browser back to the list (new GET /)

@app.route("/deletePerson", methods=["POST"])
def delete_person():
    # getlist: all the values of the checked boxes with name="ids"
    ids = sorted((int(i) for i in request.form.getlist("ids")), reverse=True)
    for i in ids:                           # delete from the end so the other positions do not move
        del persons[i]
    return redirect("/")

if __name__ == "__main__":
    app.run(port=5000, debug=True)
