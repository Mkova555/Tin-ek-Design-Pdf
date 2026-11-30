package com.example

import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.CheckStep
import com.example.data.ContactCategory
import com.example.data.DirectoryContact
import com.example.data.PlannerTask
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {
    @Test
    fun plannerTask_checkSteps_encodeAndParseCorrectly() {
        val steps = listOf(
            CheckStep("Provjeriti dostavnicu", done = true),
            CheckStep("Priložiti punomoć", done = false)
        )
        val task = PlannerTask(
            title = "Priprema ročišta",
            checks = steps.map { it.encode() }
        )

        val parsed = task.parsedChecks()
        assertEquals(2, parsed.size)
        assertTrue(parsed[0].done)
        assertEquals("Provjeriti dostavnicu", parsed[0].text)
        assertFalse(parsed[1].done)
        assertEquals("Priložiti punomoć", parsed[1].text)
    }

    @Test
    fun models_resolveEnumsWithSafeFallbacks() {
        val doc = ArchiveItem(title = "Ugovor", itemType = ArchiveItemType.DOCUMENT.name)
        assertEquals(ArchiveItemType.DOCUMENT, doc.resolvedType())

        val unknownDoc = ArchiveItem(title = "Nepoznato", itemType = "UNKNOWN")
        assertEquals(ArchiveItemType.DOCUMENT, unknownDoc.resolvedType())

        val contact = DirectoryContact(name = "Općinski sud", category = ContactCategory.SUD.name)
        assertEquals(ContactCategory.SUD, contact.resolvedCategory())
    }
}
