// Forme officielle des secteurs : un disque central (Sol) puis 9 anneaux de même épaisseur, découpés tous les 15°.
// Une ligne par anneau, du centre vers le bord ; [secteur, nombre de parts de 15°], dans le sens horaire à partir du nord.
window.HD_SECTORS = {
  center: "Sol",
  centerRadius: 0.0818, // rayon du disque central (le bord de la galaxie est à 1)
  rings: [
    [["Altus", 6], ["Barnard", 5], ["Cancri", 2], ["Gothmar", 1], ["Cantolus", 4], ["Idun", 1], ["Kelvin", 5]],
    [["Iptus", 2], ["Celeste", 4], ["Korpus", 1], ["Barnard", 2], ["Cancri", 4], ["Gothmar", 2], ["Cantolus", 2], ["Idun", 2], ["Kelvin", 1], ["Marspira", 2], ["Talus", 2]],
    [["Iptus", 2], ["Orion", 2], ["Celeste", 2], ["Korpus", 2], ["Gallux", 1], ["Morgon", 2], ["Rictus", 2], ["Saleria", 2], ["Meridian", 2], ["Idun", 1], ["Sagan", 2], ["Marspira", 3], ["Talus", 1]],
    [["Iptus", 2], ["Orion", 4], ["Korpus", 1], ["Ursa", 1], ["Gallux", 1], ["Morgon", 1], ["Rictus", 3], ["Saleria", 1], ["Guang", 1], ["Tarragon", 1], ["Meridian", 1], ["Theseus", 1], ["Sagan", 1], ["Nanos", 1], ["Hydra", 2], ["Talus", 2]],
    [["Arturion", 2], ["Falstaff", 1], ["Umlaut", 3], ["Borgus", 1], ["Ursa", 1], ["Gallux", 2], ["Hanzo", 2], ["Akira", 2], ["Guang", 1], ["Tarragon", 2], ["Theseus", 1], ["Nanos", 2], ["Andromeda", 1], ["Hydra", 1], ["Lacaille", 1], ["Tanis", 1]],
    [["Tanis", 1], ["Arturion", 1], ["Falstaff", 1], ["Mirin", 1], ["Draco", 1], ["Jin XI", 1], ["Borgus", 1], ["Ursa", 1], ["Ferris", 3], ["Hanzo", 1], ["Omega", 1], ["Akira", 1], ["Guang", 1], ["Alstrad", 2], ["Theseus", 1], ["Xzar", 1], ["Andromeda", 2], ["Lacaille", 2], ["Tanis", 1]],
    [["Arturion", 2], ["Falstaff", 1], ["Mirin", 1], ["Draco", 1], ["Jin XI", 2], ["Farsight", 1], ["Leo", 2], ["Rigel", 2], ["Omega", 1], ["Akira", 1], ["XI Tauri", 1], ["Quintus", 2], ["Xzar", 2], ["Trigon", 1], ["Ymir", 1], ["Valdis", 2], ["Tanis", 1]],
    [["Gellert", 1], ["Hawking", 1], ["L'Estrade", 3], ["Sten", 1], ["Jin XI", 1], ["Farsight", 2], ["Leo", 1], ["Rigel", 1], ["Omega", 2], ["XI Tauri", 2], ["Quintus", 1], ["Severin", 2], ["Trigon", 2], ["Ymir", 1], ["Valdis", 2], ["Gellert", 1]],
    [["Hawking", 2], ["L'Estrade", 2], ["Sten", 3], ["Farsight", 2], ["Leo", 1], ["Rigel", 2], ["Omega", 1], ["XI Tauri", 2], ["Quintus", 2], ["Severin", 1], ["Trigon", 1], ["Ymir", 2], ["Valdis", 1], ["Gellert", 2]]
  ],
};
