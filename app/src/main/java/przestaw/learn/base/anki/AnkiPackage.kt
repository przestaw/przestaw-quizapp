package przestaw.learn.base.anki

import android.database.sqlite.SQLiteDatabase
import android.graphics.BitmapFactory
import android.net.Uri
import android.text.Html
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import com.squareup.zstd.okio.zstdDecompress
import okio.ByteString.Companion.toByteString
import okio.ByteString.Companion.decodeHex
import okio.buffer
import okio.source
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.util.zip.ZipFile

class AnkiPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = listOf(AnkiImport(context))
    override fun createViewManagers(context: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

private const val MB = 1024 * 1024

private fun InputStream.copyLimited(file: File) {
    file.outputStream().use { out ->
        val block = ByteArray(65536)
        var total = 0
        while (true) {
            val n = read(block)
            if (n < 0) break
            total += n
            require(total <= 128 * MB)
            out.write(block, 0, n)
        }
    }
}

class AnkiImport(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "AnkiImport"

    @ReactMethod
    fun read(uri: String, promise: Promise) {
        try {
            val source = Uri.parse(uri)
            require(source.scheme == "content")
            val work = File(context.cacheDir, "anki-${java.util.UUID.randomUUID()}")
            check(work.mkdir())
            try {
                val archive = File(work, "deck.apkg")
                requireNotNull(context.contentResolver.openInputStream(source)).use { it.copyLimited(archive) }
                promise.resolve(ZipFile(archive).use { Reader(it).read(File(work, "collection.db")) })
            } finally {
                if (!work.deleteRecursively()) android.util.Log.w("AnkiImport", "Could not clear import cache")
            }
        } catch (e: Exception) {
            val frame = e.stackTrace.firstOrNull { it.className.startsWith("przestaw.learn.base.anki.") }
            android.util.Log.w("AnkiImport", "${e.javaClass.simpleName} at $frame")
            promise.reject("ANKI_INVALID", "Invalid APKG")
        }
    }
}

// APKG meta, media entries and template config use protobuf. Ignore unrelated fields.
private class Fields(data: ByteArray) {
    private val values = mutableMapOf<Int, MutableList<ByteArray>>()
    private val numbers = mutableMapOf<Int, Long>()
    private val input = okio.Buffer().write(data)
    private fun number(): Long {
        var result = 0L
        for (shift in 0..63 step 7) {
            val b = input.readByte().toInt() and 255
            result = result or ((b and 127).toLong() shl shift)
            if (b < 128) return result
        }
        error("Invalid protobuf integer")
    }
    init {
        var count = 0
        while (!input.exhausted()) {
            require(++count <= 20000)
            val tag = number().toInt()
            val id = tag ushr 3
            require(id > 0)
            when (tag and 7) {
                0 -> numbers[id] = number()
                1 -> input.skip(8)
                2 -> {
                    val length = number()
                    require(length in 0..input.size)
                    values.getOrPut(id) { mutableListOf() }.add(input.readByteArray(length))
                }
                5 -> input.skip(4)
                else -> error("Invalid protobuf field")
            }
        }
    }
    fun int(id: Int) = numbers[id]?.toInt()
    fun bytes(id: Int) = values[id].orEmpty()
    fun text(id: Int) = bytes(id).single().decodeToString(throwOnInvalidSequence = true)
}

private class Reader(private val zip: ZipFile) {
    private val images = Arguments.createMap()
    private var imageBytes = 0
    private var textBytes = 0
    private val version = when {
        zip.getEntry("meta") != null -> Fields(bytes("meta", false, 65536)).int(1)
        zip.getEntry("collection.anki21") != null -> 2
        else -> 1
    }
    private fun stream(name: String, compressed: Boolean): InputStream {
        val raw = zip.getInputStream(requireNotNull(zip.getEntry(name)))
        return if (compressed) raw.source().zstdDecompress().buffer().inputStream() else raw
    }
    private fun bytes(name: String, compressed: Boolean, limit: Int): ByteArray =
        stream(name, compressed).source().buffer().use {
            require(!it.request(limit.toLong() + 1))
            it.readByteArray()
        }

    private data class Media(val entry: String, val size: Int? = null, val digest: ByteArray? = null)
    private val media by lazy {
        val data = bytes("media", version == 3, 4 * MB)
        val map = mutableMapOf<String, Media>()
        if (version == 3) {
            Fields(data).bytes(1).forEachIndexed { index, raw ->
                val entry = Fields(raw)
                require(map.put(entry.text(1), Media(index.toString(), entry.int(2), entry.bytes(3).singleOrNull())) == null)
            }
        } else {
            val names = JSONObject(data.decodeToString())
            for (key in names.keys()) {
                require(key.matches(Regex("[0-9]+")) && map.put(names.getString(key), Media(key)) == null)
            }
        }
        map
    }

    private fun image(name: String) {
        if (images.hasKey(name)) return
        val item = media.getValue(name)
        val data = bytes(item.entry, version == 3, 4 * MB)
        imageBytes += data.size
        require(imageBytes <= 12 * MB && (item.size == null || data.size == item.size))
        val binary = data.toByteString()
        if (item.digest != null) require(binary.sha1() == item.digest.toByteString())
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(data, 0, data.size, options)
        require(options.outWidth > 0 && options.outHeight > 0 && options.outWidth.toLong() * options.outHeight <= 16000000)
        require(options.outMimeType in listOf("image/png", "image/jpeg", "image/webp"))
        // BitmapFactory may accept partial pixels even when the final PNG chunk is missing.
        if (options.outMimeType == "image/png") require(binary.endsWith("0000000049454e44ae426082".decodeHex()))
        requireNotNull(BitmapFactory.decodeByteArray(data, 0, data.size)).recycle()
        images.putMap(name, Arguments.createMap().apply {
            putString("mime", options.outMimeType)
            putString("hash", binary.sha256().hex())
            putString("hex", binary.hex())
        })
    }

    fun read(file: File): WritableMap {
        val name = when (version) {
            1 -> "collection.anki2"
            2 -> "collection.anki21"
            3 -> "collection.anki21b"
            else -> error("Unsupported APKG version")
        }
        require(zip.size() <= 20000 && zip.entries().asSequence().map { it.name }.toSet().size == zip.size())
        stream(name, version == 3).use { it.copyLimited(file) }
        return SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS).use { db ->
            val cards = Arguments.createArray()
            val titles = linkedSetOf<String>()
            val decks = mutableMapOf<Long, String>()
            val models = mutableMapOf<Long, Model>()
            db.rawQuery("SELECT ver, models, decks FROM col", null).use { row ->
                require(row.moveToFirst())
                when (row.getInt(0)) {
                    11 -> {
                        val legacy = JSONObject(row.getString(1))
                        for (key in legacy.keys()) {
                            val model = legacy.getJSONObject(key)
                            val fields = model.getJSONArray("flds")
                            val templates = model.getJSONArray("tmpls")
                            models[key.toLong()] = Model(model.optString("name"),
                                List(fields.length()) { fields.getJSONObject(it).getString("name") },
                                List(templates.length()) { templates.getJSONObject(it).getString("qfmt") to templates.getJSONObject(it).getString("afmt") })
                        }
                        val names = JSONObject(row.getString(2))
                        for (key in names.keys()) decks[key.toLong()] = names.getJSONObject(key).getString("name")
                    }
                    18 -> {
                        // Anki's name indexes use its own unicase collation, absent in Android SQLite.
                        db.rawQuery("SELECT id,name COLLATE BINARY FROM decks NOT INDEXED", null).use { d ->
                            while (d.moveToNext()) decks[d.getLong(0)] = d.getString(1).replace("\u001f", "::")
                        }
                        db.rawQuery("SELECT id,name COLLATE BINARY FROM notetypes NOT INDEXED", null).use { m ->
                            while (m.moveToNext()) models[m.getLong(0)] = Model(m.getString(1))
                        }
                        // Anki also exports unused stock fields/templates without corresponding note types.
                        val used = "WHERE ntid IN (SELECT mid FROM notes) ORDER BY ntid,ord"
                        db.rawQuery("SELECT ntid,name COLLATE BINARY,ord FROM fields NOT INDEXED $used", null).use { f ->
                            while (f.moveToNext()) {
                                val fields = models.getValue(f.getLong(0)).fields
                                require(fields.size == f.getInt(2))
                                fields.add(f.getString(1))
                            }
                        }
                        db.rawQuery("SELECT ntid,config,ord FROM templates NOT INDEXED $used", null).use { t ->
                            while (t.moveToNext()) {
                                val config = Fields(t.getBlob(1))
                                val templates = models.getValue(t.getLong(0)).templates
                                require(templates.size == t.getInt(2))
                                templates.add(config.text(1) to config.text(2))
                            }
                        }
                    }
                    else -> error("Unsupported collection")
                }
            }
            fun count(table: String) = db.compileStatement("SELECT count(*) FROM $table").use { it.simpleQueryForLong() }
            val expected = count("cards")
            require(expected in 1L..10000L && count("notes") in 1L..expected)
            val remaining = mutableMapOf<Long, MutableSet<Int>>()
            db.rawQuery("""SELECT n.id,n.guid,n.mid,n.flds,c.ord,c.did FROM cards c
                JOIN notes n ON c.nid=n.id ORDER BY c.id""", null).use { c ->
                while (c.moveToNext()) {
                    val fields = c.getString(3)
                    textBytes += fields.length
                    require(fields.length <= 65536 && textBytes <= 4000000)
                    val ordinal = c.getInt(4)
                    val model = models.getValue(c.getLong(2))
                    val values = fields.split('\u001f')
                    val missing = remaining.getOrPut(c.getLong(0)) { model.ordinals(values.first()) }
                    require(missing.remove(ordinal))
                    val card = model.render(values, ordinal, ::image)
                    card.putString("key", "${c.getString(1)}:$ordinal")
                    cards.pushMap(card)
                    titles.add(decks.getValue(c.getLong(5)))
                }
            }
            require(remaining.values.all { it.isEmpty() })
            require(remaining.size.toLong() == count("notes") && cards.size().toLong() == expected)
            Arguments.createMap().apply {
                putString("title", titles.joinToString(" / "))
                putArray("cards", cards)
                putMap("images", images)
            }
        }
    }
}

private class Model(val name: String, names: List<String> = emptyList(), formats: List<Pair<String,String>> = emptyList()) {
    val fields = names.toMutableList()
    val templates = formats.toMutableList()
    private val cloze get() = templates.first().first.trim() == "{{cloze:${fields[0]}}}"
    private val pattern = Regex("""\{\{c(\d+)::([^{}]+?)\}\}""")

    fun ordinals(first: String): MutableSet<Int> {
        require(fields.size == 2 && templates.size in 1..2)
        return if (cloze) pattern.findAll(first).map { it.groupValues[1].toInt() - 1 }.toMutableSet()
        else templates.indices.toMutableSet()
    }

    fun render(values: List<String>, ordinal: Int, loadImage: (String) -> Unit): WritableMap {
        require(values.size == fields.size && fields.size == 2 && ordinal >= 0)
        require(values.none { it.contains("[sound:", true) || it.contains(Regex("(?i)<(audio|video|script|svg)\\b")) })
        fun plain(html: String) = Html.fromHtml(html, Html.FROM_HTML_MODE_COMPACT).toString().trim()
        val result = Arguments.createMap()
        val front: String
        val answer: String
        if (cloze) {
            val active = pattern.findAll(values[0]).single { it.groupValues[1].toInt() == ordinal + 1 }
            answer = active.groupValues[2].substringBefore("::")
            front = pattern.replace(values[0]) { if (it.range == active.range) "[${it.groupValues[2].substringAfter("::", "...")}]" else it.groupValues[2].substringBefore("::") }
            val full = pattern.replace(values[0]) { it.groupValues[2].substringBefore("::") }
            require(!front.contains("{{") && values.none { it.contains("<img", true) })
            result.putString("explanation", plain("$full<br>${values[1]}"))
        } else {
            val (q,a) = templates[ordinal]
            val index = fields.indexOfFirst { q.trim() == "{{$it}}" }
            require(index >= 0 && a.replace(Regex("""(?i)\{\{FrontSide\}\}\s*<hr\s+id=["']?answer["']?\s*/?>"""), "").trim() == "{{${fields[1-index]}}}")
            front = values[index]
            answer = values[1-index]
        }
        require(!answer.contains("<img", true))
        val img = Regex("""(?i)<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>""")
        val matches = img.findAll(front).toList()
        val question = img.replace(front, "")
        require(matches.size <= 1 && !question.contains("<img", true))
        val image = matches.singleOrNull()?.groupValues?.get(1)
        if (image != null) loadImage(image)
        result.putString("image", image)
        result.putString("front", plain(question))
        // QuizApp exports correct choices as separate list items, followed by the explanation.
        val answers = Arguments.createArray()
        if (name == "QuizApp Basic") {
            val list = answer.substringBefore("<hr>")
            require(list.startsWith("<ul><li>") && list.endsWith("</li></ul>"))
            for (item in list.removePrefix("<ul><li>").removeSuffix("</li></ul>").split("</li><li>")) {
                answers.pushString(plain(item))
            }
            if ("<hr>" in answer) result.putString("explanation", plain(answer.substringAfter("<hr>")))
        } else answers.pushString(plain(answer))
        result.putArray("answers", answers)
        return result
    }
}
