plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.vitiola.ultron"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.vitiola.ultron"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "2.0.0"

        val backendUrl = (System.getenv("ULTRON_BACKEND_URL")
            ?: "https://ais-pre-22ti336x3chgdqgqwe3u5r-753562443543.asia-northeast1.run.app")
            .trim()
            .trimEnd('/')
        buildConfigField("String", "DEFAULT_BACKEND_URL", "\"$backendUrl\"")
    }

    val keystorePath = System.getenv("RELEASE_KEYSTORE_PATH")
    if (!keystorePath.isNullOrBlank()) {
        signingConfigs {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("RELEASE_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("RELEASE_KEY_ALIAS")
                keyPassword = System.getenv("RELEASE_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (!keystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.0")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("com.google.android.material:material:1.12.0")
}
