'use strict';
/**
 * Perfiles de usuario: alta, selección (cambia la BD activa) y PIN.
 */
const db = require('../../config/database');
const logger = require('../../utils/logger');
const { runMigrations } = require('../../database/migrationRunner');
const {
    normalizeUserName, listUsers, ensureUserFolders, publicProfile,
    setUserIcon, hasUserPin, setUserPin, removeUserPin
} = require('../../config/userManager');
const { normalizeUserIcon } = require('../../utils/validation');
const { checkPin, assertProfileAccess } = require('../../services/userAuth');

module.exports = function registrar({ handle, getActiveUser, setActiveUser }) {
    handle('list-users', async () => ({ users: listUsers(), currentUser: getActiveUser() || null }));

    handle('create-user', async (event, data) => {
        const name = normalizeUserName(data?.name);
        ensureUserFolders(name);
        logger.info(`User created: ${name}`);
        return { success: true, name };
    });

    handle('get-current-user', async () => ({ name: getActiveUser() || null }));

    handle('set-current-user', async (event, data) => {
        const name = normalizeUserName(data?.name);
        checkPin(name, data?.pin);
        const paths = ensureUserFolders(name);
        await db.__setDbPath(paths.dbPath);
        await runMigrations();
        setActiveUser(name);
        logger.info(`Active user: ${name}`);
        return { success: true, name };
    });

    handle('get-user-profile', async (event, data) => ({ profile: publicProfile(normalizeUserName(data?.name)) }));

    handle('set-user-icon', async (event, data) => {
        const name = normalizeUserName(data?.name);
        const icon = normalizeUserIcon(data?.icon);
        assertProfileAccess(name, { sessionUser: getActiveUser(), pin: data?.pin });
        ensureUserFolders(name);
        setUserIcon(name, icon);
        return { success: true, profile: publicProfile(name) };
    });

    handle('has-user-pin', async (event, data) => ({ hasPin: hasUserPin(normalizeUserName(data?.name)) }));

    handle('verify-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        try {
            checkPin(name, data?.pin);
        } catch (err) {
            if (err.code === 'PIN_INVALID') return { success: false };
            throw err;
        }
        return { success: true };
    });

    handle('set-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        if (hasUserPin(name)) checkPin(name, data?.currentPin);
        setUserPin(name, String(data?.pin ?? ''));
        return { success: true };
    });

    handle('remove-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        checkPin(name, data?.currentPin);
        removeUserPin(name);
        return { success: true };
    });
};
