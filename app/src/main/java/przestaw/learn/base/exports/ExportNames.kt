package przestaw.learn.base.exports

import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class ExportNamesPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = listOf(ExportNames(context))
    override fun createViewManagers(context: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

// URI dokumentu SAF może zawierać tylko ID. O nazwie decyduje dostawca dokumentów.
class ExportNames(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "ExportNames"

    @ReactMethod
    fun read(uri: String, children: Boolean, promise: Promise) {
        try {
            val document = Uri.parse(uri)
            require(document.scheme == "content") { "Expected a document URI" }
            val target = if (children) {
                DocumentsContract.buildChildDocumentsUriUsingTree(document, DocumentsContract.getTreeDocumentId(document))
            } else document
            val names = Arguments.createArray()
            val cursor = context.contentResolver.query(target, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            requireNotNull(cursor) { "Document provider unavailable" }.use {
                val extras = it.extras
                if (extras.getBoolean(DocumentsContract.EXTRA_LOADING) || extras.containsKey(DocumentsContract.EXTRA_ERROR)) {
                    promise.reject("EXPORT_INCOMPLETE", "Document provider returned an incomplete result")
                    return
                }
                val column = it.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)
                while (it.moveToNext()) names.pushString(requireNotNull(it.getString(column)))
            }
            promise.resolve(names)
        } catch (e: Exception) {
            promise.reject("EXPORT_NAMES", e.message, e)
        }
    }
}
