// script.js: step 7. AJAX: the page asks the server for data and updates itself, with no reload.
// AJAX = Asynchronous JavaScript And XML (JSON is used today). The request does not freeze the page.

// small helper: send one request, call done(status, data) when the answer arrives
function ajax(method, url, body, done) {
  var xhr = new XMLHttpRequest();                    // the object that makes the request
  xhr.open(method, url);                             // 1. choose method and address
  xhr.setRequestHeader("Content-Type", "application/json");
  xhr.onload = function () {                         // 3. runs later, when the answer is here
    done(xhr.status, JSON.parse(xhr.responseText));  // JSON text -> JavaScript object
  };
  xhr.onerror = function () {                        // network problem
    document.getElementById("message").textContent = "Serveur injoignable.";
  };
  xhr.send(body ? JSON.stringify(body) : null);      // 2. send (object -> JSON text)
}

// draw the table from an array of persons
function render(persons) {
  var tbody = document.getElementById("tbody");
  tbody.innerHTML = "";
  var total = 0;
  persons.forEach(function (p, i) {
    var tr = document.createElement("tr");
    tr.innerHTML = '<td><input type="checkbox" class="sel" value="' + p.id + '"></td>' +
                   "<td>" + (i + 1) + "</td><td>" + p.nom + "</td><td>" + p.prenom + "</td><td>" + p.points + "</td>";
    tbody.appendChild(tr);
    total += p.points;
  });
  document.getElementById("summary").textContent =
    persons.length + " personne(s), total de points : " + total;
}

// GET /api/persons then draw
function load() {
  ajax("GET", "/api/persons", null, function (status, data) {
    if (status === 200) { render(data); }
  });
}

// POST /api/persons with the form values, then reload the list
document.getElementById("formAdd").addEventListener("submit", function (e) {
  e.preventDefault();
  var person = {
    nom: document.getElementById("nom").value,
    prenom: document.getElementById("prenom").value,
    points: parseInt(document.getElementById("points").value, 10)
  };
  ajax("POST", "/api/persons", person, function (status) {
    if (status === 201) { e.target.reset(); load(); }          // 201 = created
    else { document.getElementById("message").textContent = "Erreur " + status; }
  });
});

// DELETE /api/persons/<id> for each checked row, then reload the list
document.getElementById("btnDelete").addEventListener("click", function () {
  var boxes = document.querySelectorAll(".sel:checked");
  var left = boxes.length;
  if (left === 0) { return; }
  boxes.forEach(function (b) {
    ajax("DELETE", "/api/persons/" + b.value, null, function () {
      left -= 1;
      if (left === 0) { load(); }                              // reload once all deletes are done
    });
  });
});

load();                                                         // first display
