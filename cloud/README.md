# 카카오 로그인과 클라우드 저장 켜기

게임은 서버가 없는 페이지라, 로그인은 카카오에, 저장은 Supabase(무료)에 맡깁니다.

## 1. 카카오디벨로퍼스 (developers.kakao.com)

1. **앱 만들기.** 앱 이름은 `종강까지 살아남기`.
2. **[앱] > [플랫폼 키] > [REST API 키]** 에서
   - 리다이렉트 URI에 `https://mwkim04.github.io/jonggang-game/final-app/` 를 그대로 등록합니다. 끝의 `/`까지 같아야 합니다.
   - **클라이언트 시크릿을 끕니다(OFF).** 공개된 페이지에는 비밀 키를 둘 수 없어서, 대신 PKCE와 등록한 주소로 확인합니다.
3. **[카카오 로그인] > [사용 설정]** 을 ON, 같은 메뉴의 **OpenID Connect** 도 ON.
4. **[카카오 로그인] > [동의항목]** 에서 **닉네임**만 설정합니다. 이메일과 프로필 사진은 켜지 않습니다.
5. REST API 키를 복사해 둡니다.

## 2. Supabase (supabase.com)

1. **New project.** 지역은 서울(Northeast Asia, Seoul)을 고릅니다.
2. **SQL Editor** 에 [`setup.sql`](setup.sql)을 붙여 넣고 Run.
3. **Authentication > Sign In / Providers > Kakao** 를 켭니다.
   - REST API Key: 카카오 REST API 키
   - Client Secret: 비워 둘 수 없으면 아무 글자나 넣습니다. 이 게임의 로그인 방식에서는 쓰지 않습니다.
   - **Allow users without an email** 을 켭니다.
4. **Project URL** 과 **publishable key** 를 복사해 둡니다.

## 3. 게임에 넣기

`docs/final-app/index.html`의 `const 구름={카카오:'', 주소:'', 키:'', ...}` 에 REST API 키, Project URL, publishable 키를 차례로 넣습니다.

**넣으면 안 되는 것:** 카카오 어드민 키와 클라이언트 시크릿, Supabase `secret` / `service_role` 키, DB 비밀번호. 저장소가 공개라 누구나 볼 수 있습니다.

## 알아 둘 것

- 저장 내용은 게임 기록뿐이고, `setup.sql`의 규칙 때문에 각자 자기 줄만 읽고 쓸 수 있습니다.
- 설정 화면의 "기록 삭제"를 누르면 저장과 계정이 함께 지워집니다.
- 무료 Supabase 프로젝트는 1주일 동안 아무도 안 쓰면 멈춥니다. 멈춰도 게임은 되고 기록은 그 기기에 남으며, 대시보드에서 다시 켜면 이어집니다.
- 기록은 각자의 브라우저가 올리는 값이라 고칠 수 있습니다. 순위표처럼 서로 겨루는 곳에 그대로 쓰면 안 됩니다.
