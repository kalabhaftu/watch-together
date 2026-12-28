-keepattributes *Annotation*
-keepclassmembers class * {
    @kotlinx.serialization.SerialName <fields>;
}
-keepclassmembers class com.watch.app.core.contracts.** { *; }
-keep class com.frostwire.jlibtorrent.swig.libtorrent_jni {*;}
