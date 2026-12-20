import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
}

// Java 17 bytecode, which Android's toolchain reads, whatever JDK builds it.
java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

dependencies {
    api(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.serialization.json)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}

// A real build's public/data, when there is one, for the test that decodes every file.
tasks.test {
    systemProperty("clubrugby.publishedData", rootProject.file("../../public/data").absolutePath)
    // The layout answers both native apps must give: packages/native-fixtures.
    systemProperty("clubrugby.nativeFixtures", rootProject.file("../native-fixtures").absolutePath)
}
