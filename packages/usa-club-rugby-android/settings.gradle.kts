pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ClubRugby"

// :core is plain Kotlin and builds anywhere with a JDK. :app needs the Android SDK, so
// `CLUB_RUGBY_CORE_ONLY=1 ./gradlew :core:test` leaves it out.
include(":core")
if (System.getenv("CLUB_RUGBY_CORE_ONLY") == null) include(":app")
