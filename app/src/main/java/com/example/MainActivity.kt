package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.FolderSpecial
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Smartphone
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.example.ui.LexArhivViewModel
import com.example.ui.screens.ArchiveScreen
import com.example.ui.screens.OverviewScreen
import com.example.ui.screens.PlannerScreen
import com.example.ui.screens.ResolvedCasesScreen
import com.example.ui.screens.StudioScreen
import com.example.ui.theme.EmeraldContainer
import com.example.ui.theme.EmeraldResolved
import com.example.ui.theme.LexArhivTheme

private const val ROUTE_OVERVIEW = "overview"
private const val ROUTE_ARCHIVE = "archive"
private const val ROUTE_PLANNER = "planner"
private const val ROUTE_CASES = "cases"
private const val ROUTE_STUDIO = "studio"

private data class NavDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val testTag: String
)

private val primaryDestinations = listOf(
    NavDestination(ROUTE_OVERVIEW, "Početna", Icons.Rounded.Home, "nav_overview"),
    NavDestination(ROUTE_ARCHIVE, "Arhiv", Icons.Rounded.FolderSpecial, "nav_archive"),
    NavDestination(ROUTE_PLANNER, "Planer", Icons.Rounded.Checklist, "nav_planner"),
    NavDestination(ROUTE_CASES, "Sporovi", Icons.Rounded.AccountBalance, "nav_cases"),
    NavDestination(ROUTE_STUDIO, "Studio", Icons.Rounded.VideoLibrary, "nav_studio")
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            LexArhivTheme {
                LexArhivApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LexArhivApp() {
    val context = LocalContext.current
    val viewModel: LexArhivViewModel = viewModel(factory = LexArhivViewModel.Factory)

    val archiveState by viewModel.archiveState.collectAsStateWithLifecycle()
    val deadlinesState by viewModel.deadlinesState.collectAsStateWithLifecycle()
    val plannerState by viewModel.plannerState.collectAsStateWithLifecycle()
    val contactsState by viewModel.contactsState.collectAsStateWithLifecycle()
    val resolvedCasesState by viewModel.resolvedCasesState.collectAsStateWithLifecycle()
    val isBusy by viewModel.isBusy.collectAsStateWithLifecycle()
    val pendingDownload by viewModel.pendingDownload.collectAsStateWithLifecycle()

    val snackbarHostState = remember { SnackbarHostState() }
    val navController = rememberNavController()
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route ?: ROUTE_OVERVIEW

    var archiveInitialTab by remember { mutableIntStateOf(0) }
    var showPrivacyDialog by remember { mutableStateOf(false) }

    var activeDownloadMime by remember { mutableStateOf("application/octet-stream") }
    val createDocLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument(activeDownloadMime)
    ) { uri ->
        viewModel.completePendingDownload(context, uri)
    }

    LaunchedEffect(pendingDownload) {
        pendingDownload?.let { req ->
            activeDownloadMime = req.mimeType
            createDocLauncher.launch(req.fileName)
        }
    }

    LaunchedEffect(Unit) {
        viewModel.messages.collect { msg ->
            snackbarHostState.showSnackbar(msg)
        }
    }

    fun navigateTo(route: String) {
        navController.navigate(route) {
            popUpTo(navController.graph.findStartDestination().id) {
                saveState = true
            }
            launchSingleTop = true
            restoreState = true
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useRail = maxWidth >= 600.dp

        Scaffold(
            contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                Column {
                    TopAppBar(
                        title = {
                            Text(
                                text = "LexArhiv",
                                style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold)
                            )
                        },
                        actions = {
                            Surface(
                                color = EmeraldContainer,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .padding(end = 12.dp)
                                    .clickable { showPrivacyDialog = true }
                                    .testTag("local_privacy_badge")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Lock,
                                        contentDescription = "Lokalna privatnost",
                                        tint = EmeraldResolved,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = "Samo uređaj",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                        color = EmeraldResolved
                                    )
                                }
                            }
                        },
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = MaterialTheme.colorScheme.background
                        )
                    )
                    if (isBusy) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    }
                }
            },
            bottomBar = {
                if (!useRail) {
                    NavigationBar {
                        primaryDestinations.forEach { dest ->
                            NavigationBarItem(
                                selected = currentRoute == dest.route,
                                onClick = {
                                    if (dest.route == ROUTE_ARCHIVE) archiveInitialTab = 0
                                    navigateTo(dest.route)
                                },
                                icon = { Icon(dest.icon, contentDescription = dest.label) },
                                label = { Text(dest.label) },
                                modifier = Modifier.testTag(dest.testTag)
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (useRail) {
                    NavigationRail {
                        primaryDestinations.forEach { dest ->
                            NavigationRailItem(
                                selected = currentRoute == dest.route,
                                onClick = {
                                    if (dest.route == ROUTE_ARCHIVE) archiveInitialTab = 0
                                    navigateTo(dest.route)
                                },
                                icon = { Icon(dest.icon, contentDescription = dest.label) },
                                label = { Text(dest.label) },
                                modifier = Modifier.testTag(dest.testTag)
                            )
                        }
                    }
                }

                NavHost(
                    navController = navController,
                    startDestination = ROUTE_OVERVIEW,
                    modifier = Modifier.weight(1f)
                ) {
                    composable(ROUTE_OVERVIEW) {
                        OverviewScreen(
                            viewModel = viewModel,
                            archiveState = archiveState,
                            deadlinesState = deadlinesState,
                            plannerState = plannerState,
                            resolvedCasesState = resolvedCasesState,
                            onNavigateToArchive = {
                                archiveInitialTab = 0
                                navigateTo(ROUTE_ARCHIVE)
                            },
                            onNavigateToDopis = {
                                archiveInitialTab = 1
                                navigateTo(ROUTE_ARCHIVE)
                            },
                            onNavigateToPlanner = { navigateTo(ROUTE_PLANNER) },
                            onNavigateToStudio = { navigateTo(ROUTE_STUDIO) },
                            onNavigateToCases = { navigateTo(ROUTE_CASES) }
                        )
                    }
                    composable(ROUTE_ARCHIVE) {
                        ArchiveScreen(
                            viewModel = viewModel,
                            archiveState = archiveState,
                            contactsState = contactsState,
                            initialTab = archiveInitialTab,
                            onOpenStudioForArchive = { item ->
                                viewModel.openInStudio(item)
                                navigateTo(ROUTE_STUDIO)
                            }
                        )
                    }
                    composable(ROUTE_PLANNER) {
                        PlannerScreen(
                            viewModel = viewModel,
                            plannerState = plannerState,
                            contactsState = contactsState
                        )
                    }
                    composable(ROUTE_CASES) {
                        ResolvedCasesScreen(
                            viewModel = viewModel,
                            resolvedCasesState = resolvedCasesState,
                            onCreateDopisFromCase = { subject, body ->
                                viewModel.prefillDopis(subject, body)
                                archiveInitialTab = 1
                                navigateTo(ROUTE_ARCHIVE)
                            }
                        )
                    }
                    composable(ROUTE_STUDIO) {
                        StudioScreen(viewModel = viewModel)
                    }
                }
            }
        }
    }

    if (showPrivacyDialog) {
        AlertDialog(
            onDismissRequest = { showPrivacyDialog = false },
            icon = {
                Icon(
                    imageVector = Icons.Rounded.Smartphone,
                    contentDescription = null,
                    tint = EmeraldResolved,
                    modifier = Modifier.size(32.dp)
                )
            },
            title = { Text("100% Privatno na vašem uređaju") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Svi vaši dokumenti, dopisi, rokovi, kontakti, sporovi, slike i video zapisi spremaju se isključivo u memoriju ovog mobitela ili tableta.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(
                        text = "• Lokalna Room SQLite baza na uređaju\n• Nema prijave, oblaka ni pristupa internetu\n• Datoteke u trezoru šifrirane su ključem uređaja (AES-256-GCM)",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { showPrivacyDialog = false }) {
                    Text("Razumijem")
                }
            }
        )
    }
}
