import { useCallback, useEffect, useRef, useState } from 'react'
import { generateVoiceSample } from '../../api/ai'
import { useSettings } from './useSettings'

// The voices of the speech model, as in the backend
const VOICE_OPTIONS = [
  'alloy',
  'ash',
  'ballad',
  'cedar',
  'coral',
  'echo',
  'marin',
  'sage',
  'shimmer',
  'verse',
].map((voice) => ({
  value: voice,
  label: voice.charAt(0).toUpperCase() + voice.slice(1),
}))

// The voice the assistant reads answers aloud with, and a sample of it
function AssistantVoiceSelector() {
  const { assistantVoice, voiceError, changeAssistantVoice } = useSettings()
  // idle, loading or playing
  const [sampleState, setSampleState] = useState('idle')
  const [sampleError, setSampleError] = useState('')
  const audioRef = useRef(null)
  const audioUrlRef = useRef(null)
  // Tells a sample that finished loading whether it is still wanted
  const sampleRequestRef = useRef(0)

  const stopSample = useCallback(() => {
    sampleRequestRef.current += 1
    audioRef.current?.pause()
    audioRef.current = null

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }

    setSampleState('idle')
  }, [])

  // Leaving the page stops the sample
  useEffect(() => stopSample, [stopSample])

  async function playSample() {
    stopSample()

    const request = sampleRequestRef.current

    setSampleError('')
    setSampleState('loading')

    try {
      const audioBlob = await generateVoiceSample(assistantVoice)

      if (sampleRequestRef.current !== request) {
        return
      }

      const audioUrl = URL.createObjectURL(audioBlob)
      const audio = new Audio(audioUrl)

      audioUrlRef.current = audioUrl
      audioRef.current = audio
      audio.onended = stopSample
      audio.onerror = () => {
        stopSample()
        setSampleError('The sample could not be played. Please try again.')
      }

      setSampleState('playing')
      await audio.play()
    } catch (error) {
      console.error('Failed to play the voice sample:', error)

      if (sampleRequestRef.current === request) {
        stopSample()
        setSampleError('The sample could not be played. Please try again.')
      }
    }
  }

  function handleVoiceChange(event) {
    stopSample()
    setSampleError('')
    changeAssistantVoice(event.target.value)
  }

  const error = voiceError || sampleError

  return (
    <div className="settings-ai-voice">
      <label className="settings-ai-voice-label" htmlFor="settings-ai-voice">
        Voice
      </label>
      <p
        id="settings-ai-voice-description"
        className="settings-ai-description"
      >
        The voice the assistant reads its answers aloud with.
      </p>

      <div className="settings-ai-voice-controls">
        <select
          id="settings-ai-voice"
          className="settings-ai-voice-select"
          value={assistantVoice}
          aria-describedby="settings-ai-voice-description"
          onChange={handleVoiceChange}
        >
          {VOICE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <button
          id="settings-ai-voice-sample"
          type="button"
          className="settings-data-button"
          disabled={sampleState === 'loading'}
          onClick={sampleState === 'playing' ? stopSample : playSample}
        >
          {sampleState === 'loading'
            ? 'Loading sample...'
            : sampleState === 'playing'
              ? 'Stop sample'
              : 'Play sample'}
        </button>
      </div>

      {error && (
        <p
          id="settings-ai-voice-error"
          className="settings-error"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  )
}

export default AssistantVoiceSelector
