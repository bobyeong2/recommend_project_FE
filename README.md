# recommend_project_FE

## 브라우저 인증 E2E

이 테스트는 실제 브라우저(Chromium)로 로그인·쿠키·CORS까지 포함한 인증 흐름 전체를 끝까지 검증합니다. 백엔드가 실제로 떠 있어야 하므로, recommend_project를 별도로 체크아웃해 그 저장소의 README대로 먼저 설정해두세요. 테스트 중 생성되는 계정은 삭제되지 않고 로컬 데이터베이스에 그대로 남습니다.

프론트엔드 저장소 루트에서 아래 순서대로 실행합니다.

1. 백엔드를 띄우고 마이그레이션을 적용합니다.

   ```sh
   docker compose -f ../recommend_project/docker-compose.yml up -d --build --wait app
   docker compose -f ../recommend_project/docker-compose.yml exec -T app alembic upgrade head
   ```

2. 프론트엔드 의존성을 설치하고 Playwright용 브라우저를 받습니다.

   ```sh
   npm ci
   npx playwright install chromium
   ```

3. E2E를 실행합니다.

   ```sh
   npm run test:e2e
   ```

참고할 점:

- 백엔드가 로컬 전용 오버라이드 설정을 쓰고 있다면, 위 compose 명령에서 `-f` 옵션을 빼고 백엔드 디렉터리 안에서 실행하세요.
- Playwright는 `VITE_API_BASE_URL=http://localhost:8000`으로 직접 빌드한 뒤 5173 포트에서 preview 서버를 띄워 테스트를 돌립니다. CORS·쿠키 검증이 이 포트에 의존하므로, 테스트가 끝날 때까지 5173 포트를 다른 용도로 쓰지 마세요.
- 백엔드는 테스트가 끝나도 계속 떠 있는 상태로 남습니다 - 반복 실행을 빠르게 하려고 일부러 그렇게 둔 것이며, 완전히 종료하려면 백엔드 디렉터리에서 `docker compose down`을 실행하세요.
- 브라우저 없이 로직만 빠르게 확인하고 싶다면 `npm test`로 Vitest만 단독 실행할 수 있습니다.

이 E2E가 CI에서 빠지지 않도록, 프론트엔드 브랜치 보호 규칙에 **Auth E2E (Chromium + backend main)** 워크플로를 필수 체크로 지정해두세요. 다만 백엔드만 단독으로 푸시된 경우에는 이 워크플로가 자동으로 트리거되지 않으므로, 프론트엔드 브랜치를 최신 백엔드 main 기준으로 다시 검증하고 싶다면 GitHub Actions에서 Run workflow를 직접 눌러 재실행하세요.

## 프로덕션 정적 빌드 서빙

실제 서비스에서는 개발 서버(Vite dev server)를 그대로 쓰지 않고, 빌드된 정적 파일을 nginx로 서빙합니다. 이 구성이 로컬에서도 똑같이 동작하는지 다음처럼 확인할 수 있습니다.

1. 프로덕션 이미지를 빌드하고 띄웁니다.

   ```sh
   docker compose -f docker-compose.prod.yml up -d --build
   ```

2. 라우팅과 캐싱이 의도대로 동작하는지 확인합니다.

   ```sh
   curl -I http://localhost:8080/login
   curl http://localhost:8080/
   # 응답 HTML에서 /assets/...로 시작하는 URL을 하나 복사해 curl -I로 다시 확인하세요.
   ```

3. 확인이 끝나면 정리합니다.

   ```sh
   docker compose -f docker-compose.prod.yml down
   ```

기대하는 결과:

- `/login`처럼 Vue Router가 처리하는 경로는 `index.html`로 응답하며, `Cache-Control: no-cache, must-revalidate`가 걸려 있어야 합니다 - 배포할 때마다 새 버전이 바로 반영되게 하기 위함입니다.
- 해시가 붙은 에셋 파일(`/assets/...`)은 `Cache-Control`에 1년짜리 `immutable`이 걸려 있어야 합니다 - 내용이 바뀌면 파일명도 같이 바뀌므로, 브라우저가 영구 캐싱해도 안전합니다.
- 이 확인 과정에는 백엔드가 필요 없습니다. 이 컨테이너는 정적 파일만 서빙하기 때문입니다.

실제로 배포할 때는 `VITE_API_BASE_URL`을 셸 환경변수나 프로젝트 `.env`에, 방문자의 브라우저에서 실제로 접근 가능한 백엔드 주소로 설정해야 합니다(로컬 기본값은 `http://localhost:8000`). 이 값은 빌드 시점에 Vite가 번들 안에 그대로 박아넣으므로, 값을 바꾸면 반드시 다시 빌드해야 적용됩니다. 그리고 이 nginx 컨테이너는 정적 파일만 서빙할 뿐 API 요청을 프록시하지는 않습니다 - API 라우팅은 백엔드 쪽 nginx가 따로 담당합니다.
