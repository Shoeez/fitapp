import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { AiError, PROVIDERS, saveAi, testKey, type Provider } from '../lib/ai'
import { Button, Sheet, cx } from './ui'
import s from './AiConnect.module.css'

// sign in to an AI with your own key, checked with one tiny request before saving
export default function AiConnect({ open, onClose, why }: { open: boolean; onClose: () => void; why?: string }) {
  const [provider, setProvider] = useState<Provider>('anthropic')
  const p = PROVIDERS.find((x) => x.id === provider)!
  const [model, setModel] = useState(p.models[0].id)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const pick = (id: Provider) => {
    setProvider(id)
    setModel(PROVIDERS.find((x) => x.id === id)!.models[0].id)
    setErr('')
  }

  const connect = async () => {
    const cfg = { provider, key: key.trim(), model: model.trim() }
    setBusy(true)
    setErr('')
    try {
      await testKey(cfg)
      await saveAi(cfg)
      setKey('')
      onClose()
    } catch (e) {
      setErr(e instanceof AiError ? e.message : 'Couldn’t connect. Check the key and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Connect an AI">
      <p className={s.lead}>{why ?? 'Photo logging, smarter food parsing and the coach run on an AI you connect. Your key stays on this phone and is only sent to the company you pick.'}</p>
      <div className={s.providers} role="radiogroup" aria-label="AI provider">
        {PROVIDERS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={provider === x.id} className={cx(s.prov, provider === x.id && s.provOn)} onClick={() => pick(x.id)}>
            {x.name}
          </button>
        ))}
      </div>

      <label className={s.field}>
        <span>API key</span>
        <input type="password" autoComplete="off" spellCheck={false} placeholder={p.keyHint} value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      <a className={s.get} href={p.keyUrl} target="_blank" rel="noreferrer">
        Get a {p.name} key <ExternalLink size={13} />
      </a>

      <label className={s.field}>
        <span>Model</span>
        {p.models.length > 1 ? (
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {p.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        ) : (
          <input value={model} onChange={(e) => setModel(e.target.value)} spellCheck={false} />
        )}
      </label>

      {provider === 'anthropic' && <p className={s.note}>A Claude Pro or Max plan can’t be used here. Apps outside Claude can only use an API key from the Claude Console, which is billed separately by usage.</p>}
      {err && (
        <p className={s.err} role="alert">
          {err}
        </p>
      )}
      <Button block variant="accent" disabled={!key.trim() || !model.trim() || busy} onClick={connect}>
        {busy ? 'Checking…' : 'Connect'}
      </Button>
    </Sheet>
  )
}
