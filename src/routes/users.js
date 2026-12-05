/**
 * src/routes/users.js
 * Usuarios en modo web: cada navegador tiene su sesión (cookie firmada) y el
 * PIN se comprueba en el servidor (SEG-01, SEG-02, ARQ-05).
 */
'use strict';

const express = require('express');
const db = require('../config/database');
const {
    normalizeUserName,
    listUsers,
    ensureUserFolders,
    saveLastUser,
    publicProfile,
    setUserIcon,
    hasUserPin,
    setUserPin,
    removeUserPin
} = require('../config/userManager');
const { normalizeUserIcon } = require('../utils/validation');
const { checkPin, assertProfileAccess } = require('../services/userAuth');
const { setSessionCookie, clearSessionCookie, bindUserDb } = require('../middleware/session');

const router = express.Router();

router.get('/users', (req, res) => {
    res.json({ users: listUsers(), currentUser: req.user || null });
});

router.get('/users/current', (req, res) => {
    res.json({ name: req.user || null });
});

router.post('/users/create', async (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        ensureUserFolders(name);
        res.json({ success: true, name });
    } catch (err) { next(err); }
});

/** Abre sesión: PIN comprobado aquí (403 si falla, 429 si está bloqueado). */
router.post('/users/select', async (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        checkPin(name, req.body?.pin);
        const { dbPath } = ensureUserFolders(name);
        await bindUserDb(name);
        // Tareas en segundo plano (avisos push) y widget siguen al último usuario elegido.
        db.__setDefaultDb(dbPath);
        saveLastUser(name);
        setSessionCookie(req, res, name);
        res.json({ success: true, name });
    } catch (err) { next(err); }
});

router.post('/users/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ success: true });
});

router.get('/users/profile', (req, res, next) => {
    try {
        const name = normalizeUserName(req.query?.name);
        res.json({ profile: publicProfile(name) });
    } catch (err) { next(err); }
});

router.post('/users/icon', (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        const icon = normalizeUserIcon(req.body?.icon); // 400 si no es un emoji/fa-* (SEG-03)
        assertProfileAccess(name, { sessionUser: req.user, pin: req.body?.pin });
        ensureUserFolders(name);
        setUserIcon(name, icon);
        res.json({ success: true, profile: publicProfile(name) });
    } catch (err) { next(err); }
});

router.get('/users/has-pin', (req, res, next) => {
    try {
        const name = normalizeUserName(req.query?.name);
        res.json({ hasPin: hasUserPin(name) });
    } catch (err) { next(err); }
});

router.post('/users/verify-pin', (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        try {
            checkPin(name, req.body?.pin);
        } catch (err) {
            if (err.code === 'PIN_INVALID') return res.json({ success: false });
            throw err;
        }
        res.json({ success: true });
    } catch (err) { next(err); }
});

/** Poner o cambiar el PIN: si ya tiene uno, hay que dar el actual. */
router.post('/users/set-pin', (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        if (hasUserPin(name)) checkPin(name, req.body?.currentPin);
        setUserPin(name, String(req.body?.pin ?? ''));
        if (req.user === name) setSessionCookie(req, res, name);
        res.json({ success: true });
    } catch (err) { next(err); }
});

router.post('/users/remove-pin', (req, res, next) => {
    try {
        const name = normalizeUserName(req.body?.name);
        checkPin(name, req.body?.currentPin);
        removeUserPin(name);
        if (req.user === name) setSessionCookie(req, res, name);
        res.json({ success: true });
    } catch (err) { next(err); }
});

module.exports = router;
