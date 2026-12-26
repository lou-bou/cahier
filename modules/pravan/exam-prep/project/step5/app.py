# app.py: step 5. Step 4 + the route /dataJson, which returns the data as JSON instead of HTML.
import mysql.connector                      # the connector: the Python module that talks to MySQL
from flask import Flask, render_template, request, redirect, jsonify   # jsonify = turn Python data into a JSON response

app = Flask(__name__)

def get_db():
    # open a connection with the parameters of the TP
    return mysql.connector.connect(host="localhost", port=3306, user="root",
                                   password="pass_root", database="db_persons")

@app.route("/")
def index():
    db = get_db()
    cur = db.cursor(dictionary=True)        # the cursor runs SQL; dictionary=True gives rows as dicts
    cur.execute("SELECT id, nom, prenom, points FROM person ORDER BY id")   # READ
    persons = cur.fetchall()                # list of dictionaries
    db.close()
    total = sum(p["points"] for p in persons)
    return render_template("index.html", persons=persons, total=total)

@app.route("/formAdd")
def form_add():
    return render_template("formAdd.html")

@app.route("/addPerson", methods=["POST"])
def add_person():
    db = get_db()
    cur = db.cursor()
    # %s = placeholder: the connector inserts the values safely (protects against SQL injection)
    cur.execute("INSERT INTO person (nom, prenom, points) VALUES (%s, %s, %s)",   # CREATE
                (request.form["nom"], request.form["prenom"], int(request.form["points"])))
    db.commit()                             # a write is only saved after commit()
    db.close()
    return redirect("/")

@app.route("/formUpdate/<int:id>")          # <int:id> = a number taken from the address
def form_update(id):
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute("SELECT id, nom, prenom, points FROM person WHERE id = %s", (id,))
    person = cur.fetchone()                 # one row (or None)
    db.close()
    return render_template("formUpdate.html", p=person)

@app.route("/updatePerson", methods=["POST"])
def update_person():
    db = get_db()
    cur = db.cursor()
    cur.execute("UPDATE person SET nom=%s, prenom=%s, points=%s WHERE id=%s",     # UPDATE
                (request.form["nom"], request.form["prenom"],
                 int(request.form["points"]), int(request.form["id"])))
    db.commit()
    db.close()
    return redirect("/")

@app.route("/deletePerson", methods=["POST"])
def delete_person():
    db = get_db()
    cur = db.cursor()
    for i in request.form.getlist("ids"):   # the id of every checked row
        cur.execute("DELETE FROM person WHERE id = %s", (int(i),))                # DELETE
    db.commit()
    db.close()
    return redirect("/")

@app.route("/dataJson")
def data_json():
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute("SELECT id, nom, prenom, points FROM person ORDER BY id")
    persons = cur.fetchall()
    db.close()
    return jsonify(persons)                 # Content-Type: application/json, body = [{"id":1,...},...]

if __name__ == "__main__":
    app.run(port=5000, debug=True)
