export const metadata = { title: "プライバシーについて | いるモン" };

export default function Privacy() {
  return (
    <div className="app">
      <header className="app-head">
        <h1 className="logo"><a href="/"><img src="/logo.png" alt="いるモン" width={1174} height={411} /></a></h1>
      </header>
      <main className="app-main">
        <section className="card prose">
          <h2>プライバシーについて</h2>
          <p>『いるモン』は、保護者の方がLINEでログインして、お子さまといっしょに遊ぶことを想定しています。お子さまご自身でのログインはご遠慮ください。</p>
          <h3>LINEから受け取る情報</h3>
          <p>LINEの「ユーザー識別子」（ランダムなID）だけです。お名前・プロフィール画像・メールアドレス・友だちリストは受け取りません。</p>
          <h3>保存する情報</h3>
          <ul>
            <li>つくったキャラの画像（キャラだけ。元の写真は保存しません）、名前、レベル</li>
            <li>QRカードで集めた「ともだちの いるモン」</li>
            <li>その日に つくった数（1日の上限のため）</li>
            <li>保護者アンケートに答えた場合、その回答（年代・お子さまの人数や年齢層・関心など。名前は聞きません。運営者は全体の集計だけを見ます）</li>
          </ul>
          <p>ログインしない場合、これらはお使いのスマホの中だけに保存されます。</p>
          <h3>撮った写真</h3>
          <p>キャラをつくるために、写真はAI（Anthropic・Google）に送られます。写真そのものはアカウントに保存しません。「図鑑に送る」を選んだときだけ、顔や住所などをぼかした切り抜きが、運営者の確認後に公開されます。</p>
          <h3>削除</h3>
          <p>マイページの「アカウントを削除」で、アカウントと保存データ（キャラ画像、作ったQRカードを含む）をすべて削除できます。</p>
          <p><a className="btn" href="/#me">もどる</a></p>
        </section>
      </main>
    </div>
  );
}
