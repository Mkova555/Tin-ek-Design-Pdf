package com.example.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.ui.LexArhivViewModel

@Composable
fun StudioScreen(viewModel: LexArhivViewModel) {
    val studioTarget by viewModel.studioTarget.collectAsStateWithLifecycle()
    var selectedTab by remember { mutableStateOf(0) } // 0 = Slike, 1 = Dokumenti, 2 = Video
    var loadedItem by remember { mutableStateOf<ArchiveItem?>(null) }

    LaunchedEffect(studioTarget) {
        studioTarget?.let { target ->
            loadedItem = target
            selectedTab = when (target.resolvedType()) {
                ArchiveItemType.IMAGE -> 0
                ArchiveItemType.VIDEO -> 2
                ArchiveItemType.DOCUMENT, ArchiveItemType.DOPIS -> 1
            }
            viewModel.clearStudioTarget()
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        SingleChoiceSegmentedButtonRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            SegmentedButton(
                selected = selectedTab == 0,
                onClick = { selectedTab = 0 },
                shape = SegmentedButtonDefaults.itemShape(index = 0, count = 3),
                modifier = Modifier.testTag("studio_tab_images")
            ) {
                Text("Slike")
            }
            SegmentedButton(
                selected = selectedTab == 1,
                onClick = { selectedTab = 1 },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 3),
                modifier = Modifier.testTag("studio_tab_documents")
            ) {
                Text("Dokumenti")
            }
            SegmentedButton(
                selected = selectedTab == 2,
                onClick = { selectedTab = 2 },
                shape = SegmentedButtonDefaults.itemShape(index = 2, count = 3),
                modifier = Modifier.testTag("studio_tab_video")
            ) {
                Text("Video")
            }
        }

        when (selectedTab) {
            0 -> StudioImageTab(viewModel = viewModel, initialArchiveItem = loadedItem?.takeIf { it.resolvedType() == ArchiveItemType.IMAGE })
            1 -> StudioDocumentTab(viewModel = viewModel, initialArchiveItem = loadedItem?.takeIf { it.resolvedType() == ArchiveItemType.DOCUMENT || it.resolvedType() == ArchiveItemType.DOPIS })
            else -> StudioVideoTab(viewModel = viewModel, initialArchiveItem = loadedItem?.takeIf { it.resolvedType() == ArchiveItemType.VIDEO })
        }
    }
}
