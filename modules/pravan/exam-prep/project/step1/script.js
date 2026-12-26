// script.js: step 1. Everything happens in the browser (client side).
// The data live in a JavaScript array of objects. A page reload loses them.
var persons = [
  { nom: "Benali", prenom: "Sara", points: 15 },
  { nom: "Haddad", prenom: "Ali", points: 12 }
];

// draw the table and the summary from the array
function render() {
  var tbody = document.getElementById("tbody");
  tbody.innerHTML = "";                       // empty the table body first
  var total = 0;
  persons.forEach(function (p, i) {           // loop over the array
    var tr = document.createElement("tr");    // create a row
    tr.innerHTML = "<td>" + (i + 1) + "</td><td>" + p.nom + "</td><td>" +
                   p.prenom + "</td><td>" + p.points + "</td>";
    tbody.appendChild(tr);                    // add the row to the DOM
    total += p.points;
  });
  document.getElementById("summary").textContent =
    persons.length + " personne(s), total de points : " + total;
}

// when the form is submitted, add the person to the array
document.getElementById("formAdd").addEventListener("submit", function (e) {
  e.preventDefault();                         // do not reload the page
  persons.push({
    nom: document.getElementById("nom").value,
    prenom: document.getElementById("prenom").value,
    points: parseInt(document.getElementById("points").value, 10)
  });
  e.target.reset();                           // clear the fields
  render();
});

render();                                     // first display
