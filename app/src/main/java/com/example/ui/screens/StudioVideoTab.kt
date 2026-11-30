package com.example.ui.screens

import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.ContentCut
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RangeSlider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.LexDefaults
import com.example.media.DocumentPdfExporter
import com.example.media.VideoEditorProcessor
import com.example.media.VideoMetadataInfo
import com.example.ui.LexArhivViewModel
import com.example.ui.components.LexEmptyState
import com.example.ui.components.SelectorDropdown
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun StudioVideoTab(
    viewModel: LexArhivViewModel,
    initialArchiveItem: ArchiveItem?
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var title by remember { mutableStateOf(initialArchiveItem?.title ?: "Video dokaz") }
    var rubrika by remember { mutableStateOf(initialArchiveItem?.rubrika ?: "Slike i video") }
    var activeVideoFile by remember { mutableStateOf<File?>(null) }
    var processedVideoFile by remember { mutableStateOf<File?>(null) }
    var videoInfo by remember { mutableStateOf<VideoMetadataInfo?>(null) }
    var trimRange by remember { mutableStateOf(0f..1f) }
    var muteAudio by remember { mutableStateOf(false) }
    var rotationDegrees by remember { mutableIntStateOf(0) }
    var isProcessing by remember { mutableStateOf(false) }

    suspend fun loadVideoBytes(bytes: ByteArray, fileName: String) {
        val cacheDir = File(context.cacheDir, "video_studio").apply { mkdirs() }
        val tempIn = File(cacheDir, "input_${System.currentTimeMillis()}.mp4")
        withContext(Dispatchers.IO) { tempIn.writeBytes(bytes) }
        val info = VideoEditorProcessor.probeVideo(tempIn)
        activeVideoFile = tempIn
        processedVideoFile = null
        videoInfo = info
        trimRange = 0f..info.durationMs.coerceAtLeast(1000L).toFloat()
        title = fileName.substringBeforeLast('.')
    }

    LaunchedEffect(initialArchiveItem) {
        if (initialArchiveItem != null && viewModel.vaultManager.hasLocalFile(initialArchiveItem.localFileName)) {
            runCatching {
                val bytes = viewModel.vaultManager.decryptToBytes(initialArchiveItem.localFileName, initialArchiveItem.encrypted)
                loadVideoBytes(bytes, initialArchiveItem.title)
            }
        }
    }

    val videoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val data = DocumentPdfExporter.readFromUri(context, uri)
                    loadVideoBytes(data.bytes, data.fileName)
                }.onFailure {
                    viewModel.notify("Greška pri učitavanju videa: ${it.localizedMessage}")
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 720.dp),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Uređivač video snimaka", style = MaterialTheme.typography.titleMedium)
                    Button(
                        onClick = {
                            videoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))
                        },
                        modifier = Modifier.testTag("studio_pick_video_button")
                    ) {
                        Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Uvezi video")
                    }
                }

                val currentFile = processedVideoFile ?: activeVideoFile
                val info = videoInfo
                if (currentFile == null || info == null) {
                    LexEmptyState(
                        title = "Nema učitane video snimke",
                        subtitle = "Uvezite MP4 video snimku za pregled, rezanje trajanja, uklanjanje zvuka ili promjenu orijentacije te spremanje u šifrirani arhiv.",
                        actionLabel = "Odaberi video",
                        onAction = {
                            videoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))
                        }
                    )
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(230.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.Black),
                        contentAlignment = Alignment.Center
                    ) {
                        AndroidView(
                            factory = { ctx ->
                                VideoView(ctx).apply {
                                    val controller = MediaController(ctx)
                                    controller.setAnchorView(this)
                                    setMediaController(controller)
                                }
                            },
                            update = { videoView ->
                                videoView.setVideoURI(Uri.fromFile(currentFile))
                                videoView.seekTo(100)
                            },
                            modifier = Modifier.fillMaxSize()
                        )
                    }

                    Text(
                        text = "Rezolucija: ${info.width}×${info.height}  •  Trajanje: ${formatMs(info.durationMs)}  •  Zvuk: ${if (info.hasAudio) "Da" else "Ne"}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    val maxMs = info.durationMs.coerceAtLeast(1000L).toFloat()
                    Text(
                        text = "Rezanje snimke: ${formatMs(trimRange.start.toLong())} – ${formatMs(trimRange.endInclusive.toLong())}",
                        style = MaterialTheme.typography.labelLarge
                    )
                    RangeSlider(
                        value = trimRange,
                        onValueChange = { trimRange = it },
                        valueRange = 0f..maxMs
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Ukloni audio zapis (Mute)", style = MaterialTheme.typography.bodyMedium)
                        Switch(checked = muteAudio, onCheckedChange = { muteAudio = it })
                    }

                    Text("Rotacija prikaza", style = MaterialTheme.typography.labelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0, 90, 180, 270).forEach { deg ->
                            FilterChip(
                                selected = rotationDegrees == deg,
                                onClick = { rotationDegrees = deg },
                                label = { Text("${deg}°") }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Naziv video zapisa") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    SelectorDropdown(
                        label = "Rubrika",
                        selected = rubrika,
                        options = LexDefaults.defaultRubrike,
                        onSelected = { rubrika = it }
                    )

                    Button(
                        onClick = {
                            val srcFile = activeVideoFile ?: return@Button
                            isProcessing = true
                            scope.launch {
                                val outDir = File(context.cacheDir, "video_studio").apply { mkdirs() }
                                val outFile = File(outDir, "trimmed_${System.currentTimeMillis()}.mp4")
                                val res = VideoEditorProcessor.trimAndProcessVideo(
                                    inputFile = srcFile,
                                    outputFile = outFile,
                                    startMs = trimRange.start.toLong(),
                                    endMs = trimRange.endInclusive.toLong(),
                                    muteAudio = muteAudio,
                                    rotationDegrees = rotationDegrees
                                )
                                isProcessing = false
                                res.onSuccess { file ->
                                    processedVideoFile = file
                                    viewModel.notify("Video obrađen (${formatMs((trimRange.endInclusive - trimRange.start).toLong())}).")
                                }.onFailure { err ->
                                    viewModel.notify("Greška obrade videa: ${err.localizedMessage}")
                                }
                            }
                        },
                        enabled = !isProcessing,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (isProcessing) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                            Spacer(Modifier.size(8.dp))
                            Text("Obrada u tijeku...")
                        } else {
                            Icon(Icons.Rounded.ContentCut, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(8.dp))
                            Text("Primijeni rezanje i obradu")
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                scope.launch {
                                    val fileToSave = processedVideoFile ?: activeVideoFile ?: return@launch
                                    val bytes = withContext(Dispatchers.IO) { fileToSave.readBytes() }
                                    val safeTitle = title.trim().ifEmpty { "Video" }
                                    viewModel.saveBytesToVault(
                                        plainBytes = bytes,
                                        title = safeTitle,
                                        rubrika = rubrika,
                                        itemType = ArchiveItemType.VIDEO,
                                        fileName = "${safeTitle.take(30)}.mp4",
                                        mimeType = "video/mp4",
                                        encrypt = true
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Spremi u arhiv")
                        }
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    val fileToSave = processedVideoFile ?: activeVideoFile ?: return@launch
                                    val bytes = withContext(Dispatchers.IO) { fileToSave.readBytes() }
                                    viewModel.requestDownload(
                                        fileName = "${title.trim().ifEmpty { "Video" }.take(30)}.mp4",
                                        mimeType = "video/mp4",
                                        bytes = bytes
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Preuzmi MP4")
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}

private fun formatMs(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val min = totalSec / 60L
    val sec = totalSec % 60L
    return String.format(Locale.US, "%02d:%02d", min, sec)
}
