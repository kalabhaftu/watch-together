package com.watch.app.feature.rooms

import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.constrainHeight

/** Keeps a stage composed while omitting its layout and input when hidden. */
internal fun Modifier.roomStageVisibility(visible: Boolean): Modifier =
    (if (visible) this else this.clearAndSetSemantics { }).layout { measurable, constraints ->
        val child = measurable.measure(constraints)
        layout(child.width, if (visible) child.height else constraints.constrainHeight(0)) {
            if (visible) child.placeRelative(0, 0)
        }
    }
