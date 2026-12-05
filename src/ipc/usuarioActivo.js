'use strict';
/**
 * Usuario activo en Electron: en memoria y persistido en
 * usuarios/.current_user.json para el siguiente arranque.
 */
const { readLastUser, saveLastUser } = require('../config/userManager');

let actual = null;
try { actual = readLastUser(); } catch (_) { /* primer arranque: aún no hay usuario */ }

function getActiveUser() {
    return actual || readLastUser();
}

function setActiveUser(name) {
    actual = name;
    saveLastUser(name);
}

module.exports = { getActiveUser, setActiveUser };
