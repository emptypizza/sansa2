import { createCoffeeVisual } from './coffee.mjs';

const invitationArt = new URL('./assets/coffee-invitation.jpg', import.meta.url);
const cups = ['decaf', 'regular'];
const messages = {
  'needs-bows': '절 25번을 마치면 내 커피를 내릴 수 있어요.',
  empty: '나눔 커피가 먼저 나갔어요.',
  holding: '들고 있는 커피를 먼저 마셔 주세요.',
  'too-far': '카운터에 가까이 가서 다시 시도해 주세요.',
  unauthorized: '산사 연결이 되면 다시 시도해 주세요.',
  offline: '산사 연결이 되면 다시 시도해 주세요.',
  'stock-full': '카운터에 나눔 커피가 가득해요.',
  'holding-tile': '손에 든 기와를 먼저 내려놓으세요.',
};

function wrapText(context, text, width) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const character of paragraph) {
      if (line && context.measureText(line + character).width > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
    lines.push(line);
  }
  return lines;
}

function makeInvitation(image, note) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1500;
  const context = canvas.getContext('2d');
  context.fillStyle = '#eeece3';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, 900, 900);
  context.fillStyle = '#40533e';
  context.font = '500 27px system-ui, sans-serif';
  context.fillText('CAFE25 × 산사', 61, 1006);
  context.font = '700 62px system-ui, sans-serif';
  context.fillText('우리, 잠깐 쉬자.', 58, 1095);
  context.fillStyle = '#5f6856';
  context.font = '400 39px system-ui, sans-serif';
  wrapText(context, note.trim(), 780).slice(0, 5).forEach((line, index) => {
    context.fillText(line, 61, 1192 + index * 49);
  });
  context.fillStyle = '#344235';
  context.font = '600 26px system-ui, sans-serif';
  context.fillText('CAFE25 산사점', 61, 1445);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(new File([blob], '산사-커피-초대.png', { type: 'image/png' }));
    else reject(Error('card-export'));
  }, 'image/png'));
}

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function createCafePanel({ panel, showPanel, requestCoffee, soundVolume, notice }) {
  let state;
  let mode = 'share';
  let busy = false;
  let visual;
  let operation = 0;

  function render() {
    const menu = panel.querySelector('[data-cafe-menu]');
    if (!menu) return;
    const byMenu = (id) => menu.querySelector(`#${id}`);
    const bows = Math.min(25, state?.bows ?? 0);
    const self = mode === 'self';
    const held = state?.held;
    const available = cups.reduce((count, kind) => count + (state?.available?.[kind] ?? 0), 0);
    byMenu('coffee-share').setAttribute('aria-pressed', !self);
    byMenu('coffee-self').setAttribute('aria-pressed', self);
    byMenu('coffee-progress').hidden = !self;
    byMenu('coffee-progress').value = bows;
    byMenu('coffee-caption').textContent = self ? `절 ${bows} / 25배 · 25배를 마치면 내 커피를 내릴 수 있어요.` : '내가 내린 한 잔을 다른 방문자가 가져갈 수 있어요.';
    const brewButton = byMenu('coffee-brew');
    brewButton.disabled = busy || !state || (self && (bows < 25 || Boolean(held)));
    brewButton.textContent = busy ? '커피를 내리고 있어요…' : '커피 내리기';
    const takeButton = byMenu('coffee-take');
    takeButton.hidden = !available && !held;
    takeButton.disabled = busy || Boolean(held);
    takeButton.textContent = held ? '이미 커피를 들고 있어요' : `나눔 커피 받기 · ${available}잔`;
  }

  function cleanUp() {
    operation += 1;
    busy = false;
    visual?.dispose();
    visual = undefined;
  }

  async function submit(action, kind, active) {
    const result = await requestCoffee(action, kind);
    if (active !== operation) return;
    busy = false;
    const output = panel.querySelector('#coffee-result');
    if (!output) return;
    output.textContent = result.error ? (messages[result.error] ?? '커피를 다시 확인해 주세요.') : {
      'brew-share': '다른 방문자를 위한 커피 한 잔을 놓았어요.',
      'brew-self': '25배를 마치고 내 커피 한 잔을 받았어요.',
      take: '다른 방문자가 내린 커피를 받았어요.',
    }[action];
    render();
  }

  function brew() {
    if (busy) return;
    const serving = mode;
    const active = ++operation;
    busy = true;
    const stage = panel.querySelector('#coffee-visual');
    stage.hidden = false;
    visual?.dispose();
    visual = createCoffeeVisual(stage);
    const finish = () => {
      if (active !== operation) return;
      submit(serving === 'self' ? 'brew-self' : 'brew-share', 'decaf', active);
    };
    if (!visual?.pour({ kind: serving === 'self' ? 'self' : 'gift', volume: soundVolume(), onDone: finish })) finish();
    render();
  }

  function openInvitation() {
    cleanUp();
    showPanel('산사에 초대해요', `<div data-cafe-invite>
      <article class="invite-card">
        <img src="${invitationArt.href}" alt="동자승과 고양이가 산사에서 커피를 건네요" width="1000" height="1000">
        <div><small>CAFE25 × 산사</small><h3>우리, 잠깐 쉬자.</h3>
        <textarea id="invite-note" rows="3" maxlength="60" aria-label="친구에게 한마디 (선택)" placeholder="지금 생각나는 사람에게 한마디."></textarea>
        <span id="invite-length">0 / 60</span><b>CAFE25 산사점</b></div>
      </article>
      <div class="invite-actions"><button id="invite-copy" class="panel-action" disabled>이미지 복사</button><button id="invite-save" class="panel-action" disabled>이미지 저장</button></div>
      <button id="invite-share" class="coffee-primary" disabled>이미지 공유</button>
      <p id="invite-result" role="status"></p>
    </div>`);
    const wrapper = panel.querySelector('[data-cafe-invite]');
    const note = wrapper.querySelector('#invite-note');
    const image = wrapper.querySelector('img');
    const save = wrapper.querySelector('#invite-save');
    const copy = wrapper.querySelector('#invite-copy');
    const share = wrapper.querySelector('#invite-share');
    const message = wrapper.querySelector('#invite-result');
    let imageFile;
    let version = 0;

    async function prepare() {
      const current = ++version;
      wrapper.querySelector('#invite-length').textContent = `${note.value.length} / 60`;
      save.disabled = copy.disabled = share.disabled = true;
      try {
        await image.decode();
        const file = await makeInvitation(image, note.value);
        if (current !== version || !wrapper.isConnected) return;
        imageFile = file;
        save.disabled = false;
        copy.disabled = !navigator.clipboard?.write || typeof ClipboardItem === 'undefined';
        share.disabled = !navigator.canShare?.({ files: [file] });
      } catch { message.textContent = '초대 카드 이미지를 준비하지 못했어요.'; }
    }
    note.oninput = prepare;
    save.onclick = () => download(imageFile);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': imageFile })]);
        message.textContent = '초대 카드 이미지를 복사했어요.';
      } catch { message.textContent = '이미지 복사를 사용할 수 없어요. 저장으로 받을 수 있어요.'; }
    };
    share.onclick = async () => {
      try { await navigator.share({ files: [imageFile], title: '산사에 초대해요' }); }
      catch (error) { if (error.name !== 'AbortError') message.textContent = '공유할 수 없어요. 이미지를 저장해 주세요.'; }
    };
    prepare();
  }

  function open() {
    cleanUp();
    mode = 'share';
    showPanel('커피 내리기', `<div data-cafe-menu>
      <div class="coffee-choices" aria-label="커피 선택">
        <button id="coffee-share" aria-pressed="true"><span aria-hidden="true">☕</span><b>무소유</b><small>다른 방문자에게</small></button>
        <button id="coffee-self" aria-pressed="false"><span aria-hidden="true">☕</span><b>풀소유</b><small>25배 후 나에게</small></button>
        <button id="coffee-invite" aria-haspopup="dialog"><span aria-hidden="true">✉</span><b>배달</b><small>사랑하는 이에게</small></button>
      </div>
      <div id="coffee-visual" class="coffee-visual" aria-label="커피 추출" hidden></div>
      <p id="coffee-caption"></p><progress id="coffee-progress" max="25" value="0" aria-label="내 커피를 위한 절 진행" hidden></progress>
      <button id="coffee-brew" class="coffee-primary">커피 내리기</button>
      <button id="coffee-take" class="panel-action" hidden>나눔 커피 받기</button>
      <p id="coffee-result" role="status"></p>
    </div>`);
    const menu = panel.querySelector('[data-cafe-menu]');
    menu.querySelector('#coffee-share').onclick = () => { if (!busy) { mode = 'share'; render(); } };
    menu.querySelector('#coffee-self').onclick = () => { if (!busy) { mode = 'self'; render(); } };
    menu.querySelector('#coffee-invite').onclick = openInvitation;
    menu.querySelector('#coffee-brew').onclick = brew;
    menu.querySelector('#coffee-take').onclick = () => {
      const kind = cups.find((kind) => state?.available?.[kind] > 0);
      if (!kind || busy) return;
      busy = true;
      render();
      submit('take', kind, ++operation);
    };
    render();
  }

  panel.addEventListener('close', () => { if (!panel.open) cleanUp(); });
  return {
    open,
    openInvitation,
    update(next) { state = next; render(); },
    showError(code) { notice(messages[code] ?? '커피를 다시 확인해 주세요.'); },
  };
}
