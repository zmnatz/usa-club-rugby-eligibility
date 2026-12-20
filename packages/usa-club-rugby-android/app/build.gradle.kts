plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "clubrugby.app"
    compileSdk = 35

    defaultConfig {
        // Change to your own before publishing.
        applicationId = "com.example.clubrugby"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        // Where the app reads the published data: the site's by default, or another
        // deploy's with -Pclubrugby.dataUrl=https://<deploy>/data (a deploy preview, say).
        val dataUrl = providers.gradleProperty("clubrugby.dataUrl")
            .getOrElse("https://usa-club-rugby-eligibility.netlify.app/data")
        buildConfigField("String", "DATA_URL", "\"$dataUrl\"")
    }

    // One committed debug key, so every CI build of the alpha APK has the same signature and
    // installs over the last. A debug key isn't secret; a release build gets its own.
    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions { jvmTarget = "17" }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(project(":core"))
    implementation(libs.kotlinx.coroutines.android)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)
    implementation(libs.compose.ui.tooling.preview)
    debugImplementation(libs.compose.ui.tooling)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.work.runtime)
}
