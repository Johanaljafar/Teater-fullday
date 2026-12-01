package com.theaterfullday.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.theaterfullday.app.util.StageSoundId
import com.theaterfullday.app.util.StageSoundSettings
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.stageSoundDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "theater_fullday_sound_prefs"
)

class SoundPreferencesRepository(private val context: Context) {
    private object Keys {
        val SOUND_ENABLED = booleanPreferencesKey("sound_enabled")
        val SOUND_ID = stringPreferencesKey("sound_id")
    }

    val soundSettings: Flow<StageSoundSettings> = context.stageSoundDataStore.data.map { prefs ->
        StageSoundSettings(
            enabled = prefs[Keys.SOUND_ENABLED] ?: true,
            soundId = StageSoundId.fromWire(prefs[Keys.SOUND_ID])
        )
    }

    suspend fun updateSoundSettings(settings: StageSoundSettings) {
        context.stageSoundDataStore.edit { prefs ->
            prefs[Keys.SOUND_ENABLED] = settings.enabled
            prefs[Keys.SOUND_ID] = settings.soundId.wireValue
        }
    }
}
