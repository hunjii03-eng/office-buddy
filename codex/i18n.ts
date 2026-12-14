// 화면 문구 번역. 코드에는 한국어 원문을 그대로 쓰고, 그릴 때 이 표에서 사용자 언어로 바꾼다.
// 표에 없는 문장(사용자가 쓴 요청, AI의 설명, 파일 이름)은 번역하지 않고 그대로 둔다.
export const LOCALES = ['ko', 'en', 'ja', 'zh', 'es', 'fr', 'de'] as const
export type Locale = (typeof LOCALES)[number]

const FALLBACK: Locale = 'en'

// [ko, en, ja, zh, es, fr, de]
const ROWS: readonly (readonly [string, string, string, string, string, string, string])[] = [
  // 사무실
  ['온라인', 'Online', 'オンライン', '在线', 'En línea', 'En ligne', 'Online'],
  ['작업 중', 'Busy', '作業中', '忙碌', 'Ocupado', 'Occupé', 'Beschäftigt'],
  ['자리 비움', 'Away', '退席中', '离开', 'Ausente', 'Absent', 'Abwesend'],
  ['오프라인', 'Offline', 'オフライン', '离线', 'Sin conexión', 'Hors ligne', 'Offline'],
  ['잠시만 더 기다려주세요', 'Just a moment longer', 'もう少しお待ちください', '请再稍等一下', 'Espera un poco más', 'Encore un instant', 'Bitte noch kurz warten'],
  ['자는 동안 우주선 게임 하기', 'Play the rocket game while it sleeps', '寝ている間にロケットゲームで遊ぶ', '趁它睡觉玩火箭游戏', 'Jugar al cohete mientras duerme', 'Jouer à la fusée pendant la sieste', 'Raketenspiel spielen, solange es schläft'],
  ['게임 그만하기', 'Stop playing', 'ゲームをやめる', '不玩了', 'Dejar de jugar', 'Arrêter de jouer', 'Spiel beenden'],
  ['할 일이 없어서 자고 있어요', 'Nothing to do, taking a nap', 'やることがないので寝ています', '没事可做，正在打盹', 'Sin tareas, echando la siesta', 'Rien à faire, petite sieste', 'Nichts zu tun, kurzes Nickerchen'],
  ['잠깐 쉬고 있어요', 'Taking a short break', '少し休憩しています', '正在稍作休息', 'Tomando un descanso', 'Petite pause en cours', 'Mache kurz Pause'],
  ['자료를 찾고 있어요', 'Looking things up', '資料を探しています', '正在查找资料', 'Buscando información', 'Recherche en cours', 'Suche nach Infos'],
  ['글을 가져오고 있어요', 'Fetching a page', 'ページを取得しています', '正在获取网页', 'Obteniendo una página', 'Récupération de la page', 'Lade eine Seite'],
  ['파일을 읽고 있어요', 'Reading a file', 'ファイルを読んでいます', '正在读取文件', 'Leyendo un archivo', "Lecture d'un fichier", 'Lese eine Datei'],
  ['문서를 뒤져보고 있어요', 'Searching the files', 'ファイルを検索しています', '正在搜索文件', 'Buscando en los archivos', 'Recherche dans les fichiers', 'Durchsuche die Dateien'],
  ['매뉴얼을 보고 있어요', 'Checking the manual', 'マニュアルを確認しています', '正在查看手册', 'Consultando el manual', 'Consultation du manuel', 'Schaue ins Handbuch'],
  ['파일을 고치고 있어요', 'Editing a file', 'ファイルを編集しています', '正在编辑文件', 'Editando un archivo', "Modification d'un fichier", 'Bearbeite eine Datei'],
  ['명령을 실행하고 있어요', 'Running a command', 'コマンドを実行しています', '正在运行命令', 'Ejecutando un comando', "Exécution d'une commande", 'Führe einen Befehl aus'],
  ['동료에게 일을 맡기고 있어요', 'Handing work to a teammate', '同僚に仕事を任せています', '正在把工作交给同事', 'Delegando en un compañero', 'Délégation à un collègue', 'Gebe Arbeit an Kollegen ab'],
  ['답을 기다리고 있어요', 'Waiting for your answer', '回答を待っています', '正在等待您的回答', 'Esperando tu respuesta', 'En attente de votre réponse', 'Warte auf deine Antwort'],
  ['웹페이지를 살펴보고 있어요', 'Looking through a web page', 'ウェブページを見ています', '正在浏览网页', 'Revisando una página web', "Lecture d'une page web", 'Sehe mir eine Webseite an'],
  ['{0} 도구를 쓰고 있어요', 'Using the {0} tool', '{0} ツールを使っています', '正在使用 {0} 工具', 'Usando la herramienta {0}', "Utilisation de l'outil {0}", 'Nutze das Werkzeug {0}'],
  ['네!', 'OK!', 'はい!', '好的!', '¡Sí!', 'Oui !', 'Ja!'],
  ['다음 할 일을 정리하고 있어요', 'Working out the next step', '次の作業を整理しています', '正在整理下一步', 'Pensando el siguiente paso', 'Préparation de la suite', 'Plane den nächsten Schritt'],
  ['답변을 쓰고 있어요', 'Writing the answer', '回答を書いています', '正在撰写回答', 'Escribiendo la respuesta', 'Rédaction de la réponse', 'Schreibe die Antwort'],
  ['보고서를 가져왔어요', 'Your report is ready', 'レポートをお持ちしました', '报告已送到', 'Tu informe está listo', 'Votre rapport est prêt', 'Dein Bericht ist fertig'],
  ['요청을 살펴보고 있어요', 'Reading your request', 'ご依頼を確認しています', '正在查看您的请求', 'Leyendo tu solicitud', 'Lecture de votre demande', 'Lese deine Anfrage'],
  ['자료를 들고 돌아오고 있어요', 'Coming back with the material', '資料を持って戻っています', '正在带着资料返回', 'Volviendo con el material', 'Retour avec les documents', 'Komme mit den Infos zurück'],
  ['가져온 자료: {0}', 'Brought back: {0}', '持ち帰った資料: {0}', '带回的资料:{0}', 'Material traído: {0}', 'Documents rapportés : {0}', 'Mitgebracht: {0}'],
  ['{0} 내용을 바탕으로 생각하고 있어요', 'Thinking based on {0}', '{0} をもとに考えています', '正在根据 {0} 思考', 'Pensando a partir de {0}', 'Réflexion à partir de {0}', 'Denke auf Basis von {0} nach'],
  ['{0}초 걸렸어요. 보고서를 열어 보세요', 'Took {0}s. Open your report', '{0}秒かかりました。レポートを開いてください', '用时 {0} 秒。请打开报告', 'Tardó {0} s. Abre tu informe', 'Terminé en {0} s. Ouvrez le rapport', '{0} s gedauert. Öffne den Bericht'],
  ['하던 일을 멈췄어요', 'Stopped what I was doing', '作業を止めました', '已停止当前工作', 'He dejado lo que hacía', 'Travail interrompu', 'Arbeit angehalten'],
  ['계획을 정리하고 있어요', 'Organizing the plan', '計画を整理しています', '正在整理计划', 'Organizando el plan', 'Organisation du plan', 'Ordne den Plan'],
  ['실행 결과를 확인하고 있어요', 'Checking the output', '実行結果を確認しています', '正在检查运行结果', 'Revisando el resultado', 'Vérification du résultat', 'Prüfe das Ergebnis'],
  ['실행 중인 작업을 멈추고 있어요', 'Stopping a running task', '実行中の作業を止めています', '正在停止运行中的任务', 'Deteniendo una tarea', "Arrêt d'une tâche en cours", 'Stoppe eine laufende Aufgabe'],
  ['허용되지 않은 작업이에요', "That action isn't allowed", '許可されていない操作です', '该操作不被允许', 'Esa acción no está permitida', "Cette action n'est pas autorisée", 'Diese Aktion ist nicht erlaubt'],
  ['확인이 필요해요', 'Needs your approval', '確認が必要です', '需要您确认', 'Necesita tu confirmación', 'Votre accord est nécessaire', 'Deine Bestätigung nötig'],
  ['지금까지 한 일을 정리하고 있어요', 'Summing up the work so far', 'これまでの作業を整理しています', '正在整理目前的工作', 'Resumiendo el trabajo hecho', 'Récapitulatif du travail', 'Fasse die Arbeit zusammen'],
  ['작업을 멈췄어요', 'Stopped working', '作業を停止しました', '工作已停止', 'Trabajo detenido', 'Travail arrêté', 'Arbeit gestoppt'],
  ['퇴근했어요', 'Gone home for the day', '退勤しました', '已下班', 'Se fue a casa', 'Parti pour la journée', 'Feierabend'],
  ['캐릭터 A: {0}', 'Character A: {0}', 'キャラクターA: {0}', '角色 A:{0}', 'Personaje A: {0}', 'Personnage A : {0}', 'Figur A: {0}'],
  ['사무실', 'Office', 'オフィス', '办公室', 'Oficina', 'Bureau', 'Büro'],
  ['사무실 패널을 열었습니다.', 'Opened the office pane.', 'オフィスパネルを開きました。', '已打开办公室面板。', 'Panel de oficina abierto.', 'Panneau du bureau ouvert.', 'Büro-Bereich geöffnet.'],
  ['사무실 캐릭터 패널을 엽니다', 'Opens the office character pane', 'オフィスのキャラクターパネルを開きます', '打开办公室角色面板', 'Abre el panel del personaje', 'Ouvre le panneau du personnage', 'Öffnet den Büro-Bereich'],
  ['광고 판단을 시험할 요금제를 바꿉니다', 'Switches the plan used to test ads', '広告判定を試すプランを切り替えます', '切换用于测试广告的方案', 'Cambia el plan para probar anuncios', 'Change le forfait de test des annonces', 'Wechselt den Tarif für Werbetests'],
  ['문제 상황 화면을 미리 봅니다', 'Previews the problem screens', '問題発生時の画面をプレビューします', '预览问题画面', 'Muestra las pantallas de problemas', "Aperçu des écrans d'erreur", 'Zeigt die Problem-Ansichten'],
  ['유료 고객으로 시험합니다. 광고 없이 열려요.', 'Testing as a paid customer. Opens without ads.', '有料プランで試します。広告なしで開きます。', '以付费用户测试。无广告直接打开。', 'Prueba como cliente de pago. Se abre sin anuncios.', 'Test en client payant. Ouverture sans annonce.', 'Test als zahlender Kunde. Öffnet ohne Werbung.'],
  ['무료 고객으로 시험합니다. 광고를 본 뒤 열려요.', 'Testing as a free customer. Opens after an ad.', '無料プランで試します。広告の後に開きます。', '以免费用户测试。看完广告后打开。', 'Prueba como cliente gratuito. Se abre tras un anuncio.', 'Test en client gratuit. Ouverture après une annonce.', 'Test als Gratis-Kunde. Öffnet nach der Werbung.'],
  ['{0} 화면으로 바꿨습니다.', 'Switched to the {0} screen.', '{0} 画面に切り替えました。', '已切换到 {0} 画面。', 'Cambiado a la pantalla {0}.', 'Écran {0} affiché.', 'Zur Ansicht {0} gewechselt.'],
  ['보고서 열기', 'Open report', 'レポートを開く', '打开报告', 'Abrir informe', 'Ouvrir le rapport', 'Bericht öffnen'],
  ['유료 고객은 바로 열려요', 'Opens right away for paid customers', '有料プランはすぐ開きます', '付费用户可直接打开', 'Se abre al momento para clientes de pago', "S'ouvre tout de suite pour les clients payants", 'Öffnet sofort für zahlende Kunden'],
  ['무료 고객은 광고를 본 뒤 열려요', 'Opens after an ad for free customers', '無料プランは広告の後に開きます', '免费用户看完广告后打开', 'Se abre tras un anuncio para clientes gratuitos', "S'ouvre après une annonce pour les clients gratuits", 'Öffnet nach Werbung für Gratis-Kunden'],
  ['광고 자리 (시험용)', 'Ad space (test)', '広告枠(テスト用)', '广告位(测试用)', 'Espacio publicitario (prueba)', 'Espace publicitaire (test)', 'Werbefläche (Test)'],
  ['{0}초 뒤에 보고서가 열려요', 'Report opens in {0}s', '{0}秒後にレポートが開きます', '报告将在 {0} 秒后打开', 'El informe se abre en {0} s', 'Le rapport s’ouvre dans {0} s', 'Bericht öffnet in {0} s'],
  ['취소', 'Cancel', 'キャンセル', '取消', 'Cancelar', 'Annuler', 'Abbrechen'],
  ['닫기', 'Close', '閉じる', '关闭', 'Cerrar', 'Fermer', 'Schließen'],
  ['오늘 볼 수 있는 광고를 모두 봤어요. 유료로 바꾸거나 내일 다시 열어 주세요.', "You've seen all of today's ads. Upgrade or open it again tomorrow.", '今日の広告はすべて視聴しました。有料プランにするか、明日また開いてください。', '今日广告已全部看完。请升级或明天再打开。', 'Ya viste todos los anuncios de hoy. Cambia de plan o ábrelo mañana.', "Vous avez vu toutes les annonces du jour. Passez à l'offre payante ou revenez demain.", 'Du hast alle heutigen Werbungen gesehen. Upgrade oder öffne es morgen.'],
  ['어떻게 할까요?', 'What should I do?', 'どうしますか?', '要怎么做?', '¿Qué hago?', 'Que faire ?', 'Was soll ich tun?'],
  ['답변은 보고서로 제출돼요. 사무실 패널에서 열 수 있어요 (/office)', 'The answer is filed as a report. Open it in the office pane (/office)', '回答はレポートとして提出されます。オフィスパネルで開けます (/office)', '回答将以报告形式提交,可在办公室面板打开 (/office)', 'La respuesta se entrega como informe. Ábrela en el panel de oficina (/office)', 'La réponse est remise sous forme de rapport. Ouvrez-la dans le panneau du bureau (/office)', 'Die Antwort kommt als Bericht. Öffne sie im Büro-Bereich (/office)'],
  // AI에게 다시 보내는 요청: 사용자 언어로 답하도록 함께 번역한다
  ['끊긴 곳부터 이어서 써 줘', 'Continue from where you were cut off', '途切れたところから続けて書いてください', '请从中断的地方继续写', 'Continúa desde donde te cortaste', "Continue là où tu t'es arrêté", 'Schreib dort weiter, wo du unterbrochen wurdest'],
  ['방금 요청을 다른 방법으로 다시 해 줘: {0}', 'Try that request again another way: {0}', '先ほどの依頼を別の方法でやり直してください: {0}', '请换一种方法重新处理刚才的请求:{0}', 'Vuelve a intentar esa solicitud de otra forma: {0}', 'Réessaie cette demande autrement : {0}', 'Versuche die Anfrage anders: {0}'],
  // 문제 안내
  ['다시 시도하기', 'Try again', 'もう一度試す', '重试', 'Reintentar', 'Réessayer', 'Erneut versuchen'],
  ['다른 방법으로 해보기', 'Try another way', '別の方法で試す', '换种方法', 'Probar de otra forma', 'Essayer autrement', 'Anders versuchen'],
  ['그만두기', 'Stop here', 'やめる', '放弃', 'Dejarlo', 'Abandonner', 'Aufhören'],
  ['인터넷이 끊겼어요', 'The internet is down', 'インターネットが切れました', '网络已断开', 'No hay conexión a internet', 'Internet est coupé', 'Das Internet ist weg'],
  ['우주선을 타고 신호를 찾으러 가요', 'Take the rocket to look for a signal', 'ロケットで電波を探しに行きましょう', '乘火箭去寻找信号', 'Sube al cohete a buscar señal', 'Prenez la fusée pour chercher du signal', 'Flieg mit der Rakete zum Signal'],
  ['토큰이 떨어져서 퇴근했어요', 'Out of tokens, gone home', 'トークンが切れたので退勤しました', '令牌用完,已下班', 'Sin tokens, se fue a casa', 'Plus de jetons, A est parti', 'Keine Tokens mehr, Feierabend'],
  ['전화하면 다시 부를 수 있어요', 'You can call to bring A back', '電話すれば呼び戻せます', '打电话可以叫回来', 'Puedes llamar para que vuelva', 'Un appel suffit pour le rappeler', 'Ein Anruf holt A zurück'],
  ['A에게 전화하기', 'Call A', 'Aに電話する', '给 A 打电话', 'Llamar a A', 'Appeler A', 'A anrufen'],
  ['여보세요, A예요', 'Hello, this is A', 'もしもし、Aです', '喂,我是 A', 'Hola, soy A', 'Allô, ici A', 'Hallo, hier ist A'],
  ['토큰을 충전하면 바로 출근할게요', "Top up tokens and I'll be right in", 'トークンを補充すればすぐ出勤します', '充值令牌后我马上上班', 'Recarga tokens y vuelvo enseguida', 'Rechargez les jetons et je reviens', 'Lade Tokens auf, dann komme ich'],
  ['토큰 충전하기', 'Top up tokens', 'トークンを補充する', '充值令牌', 'Recargar tokens', 'Recharger les jetons', 'Tokens aufladen'],
  ['충전했어요, 다시 와 주세요', 'Topped up, please come back', '補充しました、戻ってください', '已充值,请回来', 'Ya recargué, vuelve', "C'est rechargé, revenez", 'Aufgeladen, komm zurück'],
  ['한도가 풀릴 때까지 기다리기', 'Wait for the limit to reset', '上限が解除されるまで待つ', '等待限额重置', 'Esperar a que se renueve el límite', 'Attendre la fin de la limite', 'Warten, bis das Limit endet'],
  ['서버가 잠시 바빠요', 'The server is busy', 'サーバーが混み合っています', '服务器有点忙', 'El servidor está ocupado', 'Le serveur est occupé', 'Der Server ist ausgelastet'],
  ['잠시 뒤에 다시 하면 대개 풀려요', 'Trying again shortly usually works', '少し待って再試行すると解決します', '稍后重试通常可以解决', 'Suele resolverse al reintentar en un rato', "Réessayer un peu plus tard suffit d'ordinaire", 'Später erneut versuchen hilft meist'],
  ['로그인을 확인해야 해요', 'Please check your login', 'ログインの確認が必要です', '需要检查登录状态', 'Revisa tu inicio de sesión', 'Vérifiez votre connexion', 'Bitte Anmeldung prüfen'],
  ['계정을 다시 연결한 뒤 시도해 주세요', 'Reconnect your account and try again', 'アカウントを再接続してお試しください', '请重新连接账户后再试', 'Vuelve a conectar tu cuenta e inténtalo', 'Reconnectez votre compte et réessayez', 'Verbinde dein Konto neu und versuche es'],
  ['답변이 너무 길어서 끊겼어요', 'The answer was too long and got cut off', '回答が長すぎて途切れました', '回答过长被截断了', 'La respuesta era muy larga y se cortó', 'Réponse trop longue, elle a été coupée', 'Antwort zu lang und abgeschnitten'],
  ['이어서 쓰거나 짧게 나눠서 할 수 있어요', 'I can continue or split it into shorter parts', '続きを書くか、短く分けられます', '可以继续写或拆成短段', 'Puedo seguir o dividirla en partes', 'Je peux continuer ou la découper', 'Ich kann weiterschreiben oder aufteilen'],
  ['이어서 쓰기', 'Keep writing', '続きを書く', '继续写', 'Seguir escribiendo', 'Continuer', 'Weiterschreiben'],
  ['요청을 처리하지 못했어요', "Couldn't process the request", '依頼を処理できませんでした', '无法处理该请求', 'No se pudo procesar la solicitud', 'Impossible de traiter la demande', 'Anfrage nicht verarbeitet'],
  ['대화가 너무 길거나 첨부가 맞지 않을 수 있어요', 'The chat may be too long or an attachment may not fit', '会話が長すぎるか、添付が合わない可能性があります', '对话可能过长或附件不合适', 'La conversación puede ser larga o el adjunto no válido', 'Conversation trop longue ou pièce jointe inadaptée', 'Chat zu lang oder Anhang ungeeignet'],
  ['이 모델을 쓸 수 없어요', "This model isn't available", 'このモデルは使えません', '无法使用此模型', 'Este modelo no está disponible', "Ce modèle n'est pas disponible", 'Dieses Modell ist nicht verfügbar'],
  ['다른 모델로 바꾼 뒤 시도해 주세요', 'Switch to another model and try again', '別のモデルに変えてお試しください', '请换一个模型再试', 'Cambia de modelo e inténtalo', 'Changez de modèle et réessayez', 'Wechsle das Modell und versuche es'],
  ['문제가 생겨서 멈췄어요', 'Stopped because of a problem', '問題が発生して止まりました', '出现问题,已停止', 'Se detuvo por un problema', 'Arrêt à cause d’un problème', 'Wegen eines Problems gestoppt'],
  ['원인을 확인하지 못했어요', "Couldn't find the cause", '原因を特定できませんでした', '未能确定原因', 'No se encontró la causa', 'Cause non identifiée', 'Ursache nicht gefunden'],
  ['이 요청은 진행하지 못했어요', "Couldn't go ahead with this request", 'この依頼は進められませんでした', '无法继续此请求', 'No se pudo seguir con esta solicitud', 'Impossible de poursuivre cette demande', 'Anfrage konnte nicht fortgesetzt werden'],
  ['요청을 조금 바꾸면 도와드릴 수 있을지도 몰라요', 'Changing the request a little might help', '依頼を少し変えるとお手伝いできるかもしれません', '稍微修改请求也许就能帮上忙', 'Cambiar un poco la solicitud podría ayudar', 'Modifier un peu la demande pourrait aider', 'Eine kleine Änderung könnte helfen'],
  // 게임
  ['대기권', 'Atmosphere', '大気圏', '大气层', 'Atmósfera', 'Atmosphère', 'Atmosphäre'],
  ['성층권', 'Stratosphere', '成層圏', '平流层', 'Estratosfera', 'Stratosphère', 'Stratosphäre'],
  ['우주', 'Space', '宇宙', '太空', 'Espacio', 'Espace', 'Weltraum'],
  ['행성 지대', 'Planet belt', '惑星帯', '行星带', 'Zona de planetas', 'Zone des planètes', 'Planetenzone'],
  ['태양 권역', 'Solar zone', '太陽圏', '太阳区域', 'Zona solar', 'Zone solaire', 'Sonnenzone'],
  ['대기권을 지나고 있어요', 'Passing the atmosphere', '大気圏を通過しています', '正在穿越大气层', 'Cruzando la atmósfera', "Traversée de l'atmosphère", 'Durchquere die Atmosphäre'],
  ['성층권을 오르고 있어요', 'Climbing the stratosphere', '成層圏を上昇しています', '正在穿越平流层', 'Subiendo la estratosfera', 'Montée dans la stratosphère', 'Steige durch die Stratosphäre'],
  ['우주를 날고 있어요', 'Flying through space', '宇宙を飛んでいます', '正在太空飞行', 'Volando por el espacio', "Vol dans l'espace", 'Fliege durchs All'],
  ['행성 사이를 지나고 있어요', 'Weaving between planets', '惑星の間を進んでいます', '正在穿过行星之间', 'Pasando entre planetas', 'Passage entre les planètes', 'Fliege zwischen Planeten'],
  ['태양에 다가가고 있어요', 'Nearing the sun', '太陽に近づいています', '正在接近太阳', 'Acercándose al sol', 'Approche du soleil', 'Nähere mich der Sonne'],
  ['고도 {0} · 최고 {1}', 'Altitude {0} · Best {1}', '高度 {0} · 最高 {1}', '高度 {0} · 最高 {1}', 'Altitud {0} · Récord {1}', 'Altitude {0} · Record {1}', 'Höhe {0} · Rekord {1}'],
  ['출발 준비가 끝났어요', 'Ready for liftoff', '発射準備ができました', '准备就绪', 'Listo para despegar', 'Prêt au décollage', 'Bereit zum Start'],
  ['스페이스나 클릭으로 발사해요', 'Press space or click to launch', 'スペースかクリックで発射', '按空格或点击发射', 'Pulsa espacio o haz clic', 'Espace ou clic pour décoller', 'Leertaste oder Klick zum Start'],
  ['부딪혔어요', 'You crashed', 'ぶつかりました', '撞上了', 'Te estrellaste', 'Collision !', 'Zusammenstoß'],
  ['스페이스나 클릭으로 다시 출발해요', 'Press space or click to retry', 'スペースかクリックで再出発', '按空格或点击重新出发', 'Espacio o clic para reintentar', 'Espace ou clic pour repartir', 'Leertaste oder Klick für Neustart'],
  ['태양에 도착했어요!', 'You reached the sun!', '太陽に到着しました!', '到达太阳了!', '¡Llegaste al sol!', 'Soleil atteint !', 'Sonne erreicht!'],
  ['연결이 돌아오면 사무실로 돌아가요', "Back to the office once you're online", '接続が戻るとオフィスに帰ります', '网络恢复后返回办公室', 'Volverás a la oficina con conexión', 'Retour au bureau une fois en ligne', 'Zurück ins Büro, sobald du online bist'],
  ['우주선 게임: 고도 {0}', 'Rocket game: altitude {0}', 'ロケットゲーム: 高度 {0}', '火箭游戏:高度 {0}', 'Juego del cohete: altitud {0}', 'Jeu de la fusée : altitude {0}', 'Raketenspiel: Höhe {0}'],
  ['← 왼쪽', '← Left', '← 左', '← 左', '← Izquierda', '← Gauche', '← Links'],
  ['오른쪽 →', 'Right →', '右 →', '右 →', 'Derecha →', 'Droite →', 'Rechts →'],
  ['발사', 'Launch', '発射', '发射', 'Despegar', 'Décoller', 'Start'],
  ['여기를 클릭하면 키보드로 조종해요', 'Click here to steer with the keyboard', 'ここをクリックするとキーボードで操縦できます', '点击此处可用键盘操控', 'Haz clic aquí para usar el teclado', 'Cliquez ici pour piloter au clavier', 'Hier klicken für Tastatursteuerung'],
  ['키보드 조종 중이에요. ← →로 피하고 스페이스로 발사해요', 'Keyboard on. ← → to dodge, space to launch', 'キーボード操作中。← → で避け、スペースで発射', '键盘操控中。← → 躲避,空格发射', 'Teclado activo. ← → esquiva, espacio despega', 'Clavier actif. ← → pour éviter, espace pour décoller', 'Tastatur aktiv. ← → ausweichen, Leertaste startet'],
  // 안내 페이지
  ['지금은 인터넷이 연결되어 있어요', "You're online right now", '現在インターネットに接続しています', '目前网络已连接', 'Ahora tienes conexión', 'Vous êtes en ligne', 'Du bist gerade online'],
  ['버튼을 누르거나 와이파이를 끄면 우주선 게임으로 넘어가요.', 'Press the button or turn off Wi-Fi to switch to the rocket game.', 'ボタンを押すかWi-Fiを切るとロケットゲームに切り替わります。', '按下按钮或关闭 Wi-Fi 即可进入火箭游戏。', 'Pulsa el botón o apaga el Wi-Fi para pasar al juego.', 'Appuyez sur le bouton ou coupez le Wi-Fi pour lancer le jeu.', 'Drücke den Knopf oder schalte WLAN aus, um zum Spiel zu wechseln.'],
  ['인터넷 끊김 시연하기', 'Simulate going offline', 'オフラインを試す', '模拟断网', 'Simular sin conexión', 'Simuler une coupure', 'Offline simulieren'],
  ['연결 돌아옴 시연하기', 'Simulate coming back online', 'オンライン復帰を試す', '模拟恢复联网', 'Simular reconexión', 'Simuler le retour en ligne', 'Wieder online simulieren'],
  ['← → 또는 화면 왼쪽·오른쪽을 눌러 피하며 태양까지 올라가요', 'Dodge with ← → or by pressing the left or right side, up to the sun', '← → か画面の左右を押して避けながら太陽まで昇りましょう', '用 ← → 或点按屏幕左右躲避,一路飞向太阳', 'Esquiva con ← → o pulsando los lados y sube hasta el sol', 'Évitez avec ← → ou les côtés de l’écran, et montez jusqu’au soleil', 'Weiche mit ← → oder den Seiten aus und fliege zur Sonne'],
  ['동료의 답을 기다리고 있어요', 'Waiting for a teammate', '同僚の返事を待っています', '正在等待同事的答复', 'Esperando a un compañero', "En attente d'un collègue", 'Warte auf einen Kollegen'],
  ['승인했다면 지금 실행하고 있어요', 'If you approved it, it is running now', '承認済みなら実行中です', '如果您已批准,现在正在运行', 'Si lo aprobaste, ya se está ejecutando', "Si vous l'avez approuvé, c'est en cours", 'Falls bestätigt, läuft es jetzt'],
  ['Codex 사무실', 'Codex Office', 'Codex オフィス', 'Codex 办公室', 'Oficina de Codex', 'Bureau de Codex', 'Codex-Büro'],
  ['웹', 'Web', 'ウェブ', '网页', 'Web', 'Web', 'Web'],
  ['`/office-plan free` 또는 `/office-plan paid`로 입력해 주세요.', 'Enter `/office-plan free` or `/office-plan paid`.', '`/office-plan free` または `/office-plan paid` と入力してください。', '请输入 `/office-plan free` 或 `/office-plan paid`。', 'Escribe `/office-plan free` o `/office-plan paid`.', 'Saisissez `/office-plan free` ou `/office-plan paid`.', 'Gib `/office-plan free` oder `/office-plan paid` ein.'],
  ['`/office-demo offline`, `home`, `error`, `clear` 중 하나로 입력해 주세요.', 'Enter one of `/office-demo offline`, `home`, `error` or `clear`.', '`/office-demo offline`、`home`、`error`、`clear` のいずれかを入力してください。', '请输入 `/office-demo offline`、`home`、`error` 或 `clear`。', 'Escribe `/office-demo offline`, `home`, `error` o `clear`.', 'Saisissez `/office-demo offline`, `home`, `error` ou `clear`.', 'Gib `/office-demo offline`, `home`, `error` oder `clear` ein.'],
  ['언어', 'Language', '言語', '语言', 'Idioma', 'Langue', 'Sprache'],
  ['자동', 'Auto', '自動', '自动', 'Automático', 'Auto', 'Automatisch'],
  ['서버와 연결이 끊겼어요. 다시 연결하는 중이에요.', 'Lost the server. Reconnecting.', 'サーバーとの接続が切れました。再接続しています。', '与服务器的连接已断开,正在重新连接。', 'Se perdió el servidor. Reconectando.', 'Serveur perdu. Reconnexion en cours.', 'Serververbindung verloren. Verbinde neu.'],
  ['서버를 켤 때 나온 주소로 열어 주세요.', 'Open the address shown when the server started.', 'サーバー起動時に表示されたアドレスで開いてください。', '请使用服务器启动时显示的地址打开。', 'Abre la dirección que apareció al iniciar el servidor.', "Ouvrez l'adresse affichée au démarrage du serveur.", 'Öffne die beim Serverstart angezeigte Adresse.'],
  ['사무실: {0}', 'Office: {0}', 'オフィス: {0}', '办公室:{0}', 'Oficina: {0}', 'Bureau : {0}', 'Büro: {0}'],
  ['포트 {0}을(를) 이미 쓰고 있어요. 이미 켜져 있는지 확인해 주세요.', 'Port {0} is already in use. Check whether the server is already running.', 'ポート {0} は使用中です。すでに起動していないか確認してください。', '端口 {0} 已被占用,请检查服务器是否已在运行。', 'El puerto {0} ya está en uso. Comprueba si el servidor ya está activo.', 'Le port {0} est déjà utilisé. Vérifiez si le serveur tourne déjà.', 'Port {0} ist belegt. Prüfe, ob der Server schon läuft.'],
  ['훅을 설치했어요: {0}', 'Installed the hook: {0}', 'フックをインストールしました: {0}', '钩子已安装:{0}', 'Hook instalado: {0}', 'Hook installé : {0}', 'Hook installiert: {0}'],
  ['훅을 지웠어요: {0}', 'Removed the hook: {0}', 'フックを削除しました: {0}', '钩子已删除:{0}', 'Hook eliminado: {0}', 'Hook supprimé : {0}', 'Hook entfernt: {0}'],
  ['Codex에서 /hooks를 열어 이 훅을 신뢰해 주세요. 신뢰하기 전에는 실행되지 않아요.', 'Open /hooks in Codex and trust these hooks. They do not run until you do.', 'Codexで /hooks を開き、このフックを信頼してください。信頼するまで実行されません。', '请在 Codex 中打开 /hooks 并信任这些钩子。信任前不会运行。', 'Abre /hooks en Codex y confía en estos hooks. No se ejecutan hasta entonces.', 'Ouvrez /hooks dans Codex et approuvez ces hooks. Ils ne s’exécutent pas avant.', 'Öffne /hooks in Codex und vertraue diesen Hooks. Vorher werden sie nicht ausgeführt.'],
]

const EXACT = new Map(ROWS.filter(([ko]) => !ko.includes('{0}')).map(row => [row[0], row]))

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const PATTERNS = ROWS.filter(([ko]) => ko.includes('{0}')).map(row => ({
  row,
  match: new RegExp(`^${escapeRegExp(row[0]).replace(/\\\{(\d)\\\}/g, '(.+?)')}$`),
}))

export const translate = (locale: Locale, text: string): string => {
  if (locale === 'ko') return text
  const column = LOCALES.indexOf(locale)
  const exact = EXACT.get(text)
  if (exact) return exact[column]
  for (const { row, match } of PATTERNS) {
    const found = match.exec(text)
    if (found) return row[column].replace(/\{(\d)\}/g, (_, index) => found[Number(index) + 1])
  }

  return text
}

// 기록 줄은 "표시 문구 · 대상" 모양이라 문구만 번역하고 파일 이름은 그대로 둔다
export const translateLogLine = (locale: Locale, line: string): string => {
  const [, mark, words, target = ''] = /^(\S+) (.*?)( · .*)?$/.exec(line) ?? [null, '', line]

  return `${mark} ${translate(locale, words)}${target}`.trim()
}

// 'ko-KR', 'zh-Hans-CN', 'en_US.UTF-8' 같은 값에서 앞쪽 언어를 고른다. 없는 언어면 다음 후보로 넘어간다
export const pickLocale = (candidates: readonly (string | null | undefined)[]): Locale => {
  for (const candidate of candidates) {
    const code = candidate?.trim().toLowerCase().split(/[-_.@]/)[0]
    const found = LOCALES.find(locale => locale === code)
    if (found) return found
  }

  return FALLBACK
}

export const systemLocale = (): Locale => pickLocale([Intl.DateTimeFormat().resolvedOptions().locale])

const LANGUAGE_NAMES: Record<string, Locale> = {
  korean: 'ko', 한국어: 'ko', 한글: 'ko',
  english: 'en', 영어: 'en',
  japanese: 'ja', 日本語: 'ja', 일본어: 'ja',
  chinese: 'zh', 中文: 'zh', 简体中文: 'zh', 繁體中文: 'zh', 중국어: 'zh',
  spanish: 'es', español: 'es', espanol: 'es', 스페인어: 'es',
  french: 'fr', français: 'fr', francais: 'fr', 프랑스어: 'fr',
  german: 'de', deutsch: 'de', 독일어: 'de',
}

// Claude Code의 language 설정은 "japanese"처럼 자유롭게 적는 값이다. 코드도 이름도 알아듣고, 모르면 undefined다
export const localeFromSetting = (value: unknown): Locale | undefined => {
  if (typeof value !== 'string') return undefined
  const text = value.trim().toLowerCase()
  const code = text.split(/[-_.@]/)[0]

  return LANGUAGE_NAMES[text] ?? LOCALES.find(locale => locale === code)
}

// 한글은 한 칸, 영문과 숫자는 반 칸 정도로 세어서 글자 폭을 어림한다
export const widthOf = (ch: string) => (ch.charCodeAt(0) > 255 ? 1 : 0.55)

export const textWidth = (text: string) => [...text].reduce((sum, ch) => sum + widthOf(ch), 0)

export const translationRows = ROWS
