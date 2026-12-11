package com.schubsi.captured_content_reader.storageaccess

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.Settings
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/**
 * Speicherzugriff für die App: Vollzugriff prüfen/anfragen und Ordner wählen.
 *
 * MANAGE_EXTERNAL_STORAGE ist keine Laufzeit-Berechtigung: Sie wird nur in den
 * Systemeinstellungen erteilt. Deshalb helfen checkPermissions/requestPermissions
 * hier nicht; stattdessen wird die Einstellungsseite geöffnet und nach der
 * Rückkehr erneut geprüft.
 */
@TauriPlugin
class StorageAccessPlugin(private val activity: Activity) : Plugin(activity) {

    private fun granted(): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager()

    private fun resolveGranted(invoke: Invoke) {
        invoke.resolve(JSObject().put("granted", granted()))
    }

    @Command
    fun hasAllFilesAccess(invoke: Invoke) {
        resolveGranted(invoke)
    }

    @Command
    fun requestAllFilesAccess(invoke: Invoke) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            invoke.reject("Zugriff auf alle Dateien gibt es erst ab Android 11")
            return
        }
        if (granted()) {
            resolveGranted(invoke)
            return
        }
        val appIntent = Intent(
            Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
            Uri.parse("package:${activity.packageName}")
        )
        try {
            startActivityForResult(invoke, appIntent, "onAllFilesAccessResult")
        } catch (e: ActivityNotFoundException) {
            // Manche Geräte kennen die App-spezifische Seite nicht: dann die allgemeine Liste öffnen.
            val listIntent = Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
            startActivityForResult(invoke, listIntent, "onAllFilesAccessResult")
        }
    }

    // Die Einstellungsseite liefert kein brauchbares Ergebnis (immer RESULT_CANCELED),
    // deshalb wird nach der Rückkehr einfach neu geprüft.
    @ActivityCallback
    private fun onAllFilesAccessResult(invoke: Invoke, result: ActivityResult) {
        resolveGranted(invoke)
    }

    /**
     * Öffnet die Android-Ordnerauswahl und liefert den gewählten Ordner als
     * normalen Dateipfad ({ path: null } bei Abbruch). Mit dem Vollzugriff aus
     * requestAllFilesAccess kann Rust diesen Pfad direkt mit std::fs lesen,
     * deshalb wird keine dauerhafte URI-Freigabe angefordert.
     */
    @Command
    fun pickFolder(invoke: Invoke) {
        startActivityForResult(invoke, Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), "onPickFolderResult")
    }

    @ActivityCallback
    private fun onPickFolderResult(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            invoke.resolve(JSObject().put("path", null))
            return
        }
        val path = treeUriToPath(uri)
        if (path == null) {
            invoke.reject("Dieser Speicherort wird nicht unterstützt: $uri")
            return
        }
        invoke.resolve(JSObject().put("path", path))
    }

    /**
     * Rechnet eine Tree-URI der Ordnerauswahl in einen Dateipfad um, z. B.
     * content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FX
     * → /storage/emulated/0/Documents/X
     */
    private fun treeUriToPath(uri: Uri): String? {
        val docId = DocumentsContract.getTreeDocumentId(uri)
        return when (uri.authority) {
            "com.android.externalstorage.documents" -> {
                val volume = docId.substringBefore(':')
                val relative = docId.substringAfter(':', "")
                val base = when (volume) {
                    "primary" -> Environment.getExternalStorageDirectory().path
                    "home" -> Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS).path
                    else -> "/storage/$volume" // SD-Karte oder USB-Speicher, z. B. 1234-ABCD
                }
                if (relative.isEmpty()) base else "$base/$relative"
            }
            // Download-Anbieter: Ordner kommen als "raw:/storage/..."
            "com.android.providers.downloads.documents" ->
                if (docId.startsWith("raw:")) docId.removePrefix("raw:") else null
            else -> null
        }
    }
}
