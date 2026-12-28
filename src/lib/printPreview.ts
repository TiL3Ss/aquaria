export function showPrintPreview(html: string) {
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-label', 'Vista previa del PDF')
  dialog.style.cssText = 'margin:auto;padding:0;border:0;border-radius:16px;width:min(96vw,1200px);height:92dvh;background:white;color:#183451;box-shadow:0 16px 60px #10294055'

  const layout = document.createElement('div')
  layout.style.cssText = 'display:flex;flex-direction:column;height:100%'
  const toolbar = document.createElement('div')
  toolbar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:12px;border-bottom:1px solid #dbe4ee'
  const frame = document.createElement('iframe')
  frame.title = 'Vista previa del PDF'
  frame.style.cssText = 'border:0;width:100%;flex:1;min-height:0'
  frame.sandbox.add('allow-same-origin', 'allow-modals')

  function button(label: string, primary: boolean, action: () => void) {
    const el = document.createElement('button')
    el.type = 'button'
    el.textContent = label
    el.style.cssText = 'padding:10px 12px;border-radius:12px;font-size:13px;font-weight:600;cursor:pointer'
    el.style.background = primary ? '#1d59bb' : '#edf2f7'
    el.style.color = primary ? 'white' : '#183451'
    el.onclick = action
    toolbar.append(el)
    return el
  }

  const print = button('Guardar como PDF / Imprimir', true, () => frame.contentWindow?.print())
  print.disabled = true
  button('Cancelar', false, () => dialog.close())
  frame.onload = () => { print.disabled = false }
  frame.srcdoc = html
  layout.append(toolbar, frame)
  dialog.append(layout)
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}
