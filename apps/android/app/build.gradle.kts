import java.io.FileInputStream
import java.net.URI
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.kotlin.serialization)
}

val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        FileInputStream(file).use { load(it) }
    }
}

// Watch production endpoints are fixed for every installed build.
val defaultApiOrigin = "https://172.233.12.170:8443"
val releaseApiOrigin = defaultApiOrigin
val configuredWebOrigin = "https://172.233.12.170"
val firebaseFields = listOf("FIREBASE_APP_ID", "FIREBASE_PROJECT_ID", "FIREBASE_API_KEY", "FIREBASE_SENDER_ID")
val firebaseValues = firebaseFields.associateWith { localProps.getProperty(it, "").trim() }
require(firebaseValues.values.all { it.isEmpty() } || firebaseValues.values.all { it.matches(Regex("[A-Za-z0-9_:.-]+")) }) {
    "Set all four Firebase client identifiers in local.properties, or leave all of them unset."
}

// Environment variables take precedence over the untracked Android local.properties.
val releaseSigningFields = listOf(
    "WATCH_ANDROID_KEYSTORE_PATH",
    "WATCH_ANDROID_KEYSTORE_PASSWORD",
    "WATCH_ANDROID_KEY_ALIAS",
    "WATCH_ANDROID_KEY_PASSWORD",
)
val releaseSigningValues = releaseSigningFields.associateWith { name ->
    providers.environmentVariable(name).orNull?.takeIf { it.isNotBlank() }
        ?: localProps.getProperty(name)?.takeIf { it.isNotBlank() }
}
val hasReleaseSigning = releaseSigningValues.values.any { it != null }
require(!hasReleaseSigning || releaseSigningValues.values.all { it != null }) {
    "Set all four WATCH_ANDROID signing values in the environment or local.properties, or leave all unset for an unsigned release."
}
val releaseKeystore = if (hasReleaseSigning) {
    rootProject.file(requireNotNull(releaseSigningValues["WATCH_ANDROID_KEYSTORE_PATH"])).also {
        require(it.isFile) { "The configured Android release keystore file does not exist." }
    }
} else null

fun linkHost(origin: String): String = requireNotNull(URI(origin).host)

android {
    namespace = "com.watch.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.watch.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "DEFAULT_API_ORIGIN", "\"$defaultApiOrigin\"")
        buildConfigField("String", "WEB_ORIGIN", "\"$configuredWebOrigin\"")
        firebaseValues.forEach { (name, value) -> buildConfigField("String", name, "\"$value\"") }
        manifestPlaceholders["watchLinkHost"] = linkHost(configuredWebOrigin.ifBlank { defaultApiOrigin })
    }

    val releaseSigning = releaseKeystore?.let { keystore ->
        signingConfigs.create("watchRelease") {
            storeFile = keystore
            storePassword = requireNotNull(releaseSigningValues["WATCH_ANDROID_KEYSTORE_PASSWORD"])
            keyAlias = requireNotNull(releaseSigningValues["WATCH_ANDROID_KEY_ALIAS"])
            keyPassword = requireNotNull(releaseSigningValues["WATCH_ANDROID_KEY_PASSWORD"])
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
        }
        release {
            if (releaseSigning != null) signingConfig = releaseSigning
            buildConfigField("String", "DEFAULT_API_ORIGIN", "\"$releaseApiOrigin\"")
            manifestPlaceholders["watchLinkHost"] = linkHost(configuredWebOrigin.ifBlank { releaseApiOrigin })
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
        aidl = false
        shaders = false
    }

    lint {
        abortOnError = true
        checkReleaseBuilds = false
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

tasks.matching { it.name == "preReleaseBuild" }.configureEach {
    doFirst {
        val origin = runCatching { URI(releaseApiOrigin) }.getOrNull()
        require(origin?.scheme == "https" && origin.host != null && origin.userInfo == null &&
            origin.rawQuery == null && origin.rawFragment == null && origin.path.isNullOrEmpty()) {
            "Set RELEASE_API_ORIGIN to the HTTPS Watch origin before building a release."
        }
        require(linkHost(releaseApiOrigin).matches(Regex("[A-Za-z0-9.-]+"))) { "Invalid WEB_LINK_HOST." }
    }
}

kotlin {
    jvmToolchain(17)
}

dependencyLocking {
    lockAllConfigurations()
}

dependencies {
    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.exifinterface)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.browser)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)

    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.layout)
    implementation(libs.androidx.compose.material3.adaptive.navigation)
    implementation(libs.androidx.compose.material3.adaptive.navigation3)

    implementation(libs.androidx.navigation3.ui)
    implementation(libs.androidx.navigation3.runtime)
    implementation(libs.androidx.lifecycle.viewmodel.navigation3)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.firebase.messaging)
    implementation(libs.firebase.installations)
    // Align Firebase's transitive dependencies with the cached, locked versions.
    implementation(libs.play.services.tasks)
    implementation(libs.play.services.basement)
    implementation(libs.kotlin.stdlib.jdk7)
    implementation(libs.kotlin.stdlib.jdk8)
    implementation(libs.coil.compose)
    implementation(libs.hugeicons.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.okhttp)

    implementation(libs.media3.exoplayer)
    implementation(libs.media3.muxer)
    implementation(libs.jlibtorrent.android)
    implementation(libs.media3.exoplayer.dash)
    implementation(libs.media3.exoplayer.hls)
    implementation(libs.media3.session)
    implementation(libs.media3.ui)
    implementation(libs.media3.datasource.okhttp)
    implementation(libs.livekit.android)

    testImplementation(libs.junit)

    debugImplementation(libs.androidx.compose.ui.tooling)
}
