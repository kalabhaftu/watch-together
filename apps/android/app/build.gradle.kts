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

val defaultApiOrigin = (localProps.getProperty("API_ORIGIN")
    ?: System.getenv("WATCH_API_ORIGIN")
    ?: "http://10.0.2.2:3001").trimEnd('/')
val releaseApiOrigin = (localProps.getProperty("RELEASE_API_ORIGIN")
    ?: System.getenv("WATCH_RELEASE_API_ORIGIN")
    ?: defaultApiOrigin.takeIf { it.startsWith("https://") }.orEmpty()).trimEnd('/')
val configuredLinkHost = localProps.getProperty("WEB_LINK_HOST") ?: System.getenv("WATCH_WEB_LINK_HOST")
val configuredWebOrigin = (localProps.getProperty("WEB_ORIGIN") ?: System.getenv("WATCH_WEB_ORIGIN")).orEmpty().trimEnd('/')
fun linkHost(origin: String): String = configuredLinkHost ?: runCatching { URI(origin).host }.getOrNull() ?: "localhost"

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
        manifestPlaceholders["watchLinkHost"] = linkHost(configuredWebOrigin.ifBlank { defaultApiOrigin })
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
        }
        release {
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
    implementation(libs.coil.compose)
    implementation(libs.hugeicons.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.okhttp)

    implementation(libs.media3.exoplayer)
    implementation(libs.media3.exoplayer.dash)
    implementation(libs.media3.exoplayer.hls)
    implementation(libs.media3.session)
    implementation(libs.media3.ui)
    implementation(libs.media3.datasource.okhttp)
    implementation(libs.livekit.android)

    debugImplementation(libs.androidx.compose.ui.tooling)
}
