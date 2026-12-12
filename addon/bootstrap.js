/* global Zotero, Services, APP_SHUTDOWN */
/* exported install, startup, shutdown, uninstall */
'use strict';

var AnimatedMarkupsCore;
var AnimatedMarkups;

function install() {}

async function startup({ id, rootURI }) {
	await Zotero.initializationPromise;
	Services.scriptloader.loadSubScript(rootURI + 'content/core.js');
	Services.scriptloader.loadSubScript(rootURI + 'content/main.js');
	AnimatedMarkups.init({ id, rootURI });
}

function shutdown(data, reason) {
	if (typeof APP_SHUTDOWN !== 'undefined' && reason === APP_SHUTDOWN) {
		return;
	}
	if (AnimatedMarkups) {
		AnimatedMarkups.shutdown();
	}
	AnimatedMarkups = undefined;
	AnimatedMarkupsCore = undefined;
}

function uninstall() {}
