# app.py: step 7. The REST service of step 6 + one page (/) that talks to it with AJAX.
# REST idea: one address per resource (/api/persons), the HTTP method says the action:
#   GET = read, POST = create, PUT = update, DELETE = delete
import mysql.connector
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)

def get_db():
    return mysql.connector.connect(host="localhost", port=3306, user="root",
                                   password="pass_root", database="db_persons")

@app.route("/")                                      # the only HTML page: a Single Page App
def index():
    return render_template("index.html")              # no data inside: JavaScript fetches them

@app.route("/api/persons", methods=["GET"])           # list all
def list_persons():
    db = get_db(); cur = db.cursor(dictionary=True)
    cur.execute("SELECT id, nom, prenom, points FROM person ORDER BY id")
    rows = cur.fetchall(); db.close()
    return jsonify(rows)                              # status 200 by default

@app.route("/api/persons/<int:id>", methods=["GET"])  # read one
def get_person(id):
    db = get_db(); cur = db.cursor(dictionary=True)
    cur.execute("SELECT id, nom, prenom, points FROM person WHERE id = %s", (id,))
    row = cur.fetchone(); db.close()
    if row is None:
        return jsonify({"error": "not found"}), 404   # the status code tells what happened
    return jsonify(row)

@app.route("/api/persons", methods=["POST"])          # create
def create_person():
    data = request.get_json()                         # the JSON body sent by the client
    db = get_db(); cur = db.cursor()
    cur.execute("INSERT INTO person (nom, prenom, points) VALUES (%s, %s, %s)",
                (data["nom"], data["prenom"], int(data["points"])))
    db.commit()
    new_id = cur.lastrowid                            # the id MySQL just gave
    db.close()
    return jsonify({"id": new_id, **data}), 201       # 201 = created

@app.route("/api/persons/<int:id>", methods=["PUT"])  # update
def update_person(id):
    data = request.get_json()
    db = get_db(); cur = db.cursor()
    cur.execute("UPDATE person SET nom=%s, prenom=%s, points=%s WHERE id=%s",
                (data["nom"], data["prenom"], int(data["points"]), id))
    db.commit(); changed = cur.rowcount; db.close()
    if changed == 0:
        return jsonify({"error": "not found"}), 404
    return jsonify({"id": id, **data})

@app.route("/api/persons/<int:id>", methods=["DELETE"])   # delete
def delete_person(id):
    db = get_db(); cur = db.cursor()
    cur.execute("DELETE FROM person WHERE id = %s", (id,))
    db.commit(); deleted = cur.rowcount; db.close()
    if deleted == 0:
        return jsonify({"error": "not found"}), 404
    return jsonify({"deleted": id})

if __name__ == "__main__":
    app.run(port=5000, debug=True)
