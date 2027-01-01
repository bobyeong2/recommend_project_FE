# recommend_project_FE

## 브라우저 인증 E2E

recommend_project의 README에 따라 설정한 임시 사이드 체크아웃을 사용하세요.
테스트는 고유한 계정을 하나 생성하며, 이 계정은 로컬 데이터베이스에 그대로 남습니다. 프론트엔드 루트에서 다음을 실행하세요.

```sh
docker compose -f ../recommend_project/docker-compose.yml up -d --build --wait app
docker compose -f ../recommend_project/docker-compose.yml exec -T app alembic upgrade head
npm ci
npx playwright install chromium
npm run test:e2e
```

백엔드 로컬 오버라이드를 사용 중이라면 `-f` 옵션 없이 백엔드 디렉터리에서 Compose 명령을 실행하세요. Playwright는 `VITE_API_BASE_URL=http://localhost:8000`으로 빌드하고 로컬호스트 5173 포트에서 preview를 직접 점유합니다(CORS·쿠키 테스트를 위해 이 포트를 비워두세요). 백엔드는 반복 실행을 위해 계속 떠 있는 상태로 둡니다. 멈추려면 해당 디렉터리에서 `docker compose down`을 실행하세요.
`npm test`는 Vitest만 단독으로 실행합니다.

프론트엔드 브랜치 보호 규칙에 **Auth E2E (Chromium + backend main)** 워크플로를 필수로 지정하세요. 백엔드 단독 푸시는 이 워크플로를 트리거하지 않습니다. 프론트엔드 브랜치를 최신 백엔드 main 기준으로 다시 테스트하려면 Run workflow를 사용하세요.

## 프로덕션 정적 빌드 서빙

로컬에서 nginx 이미지를 띄워 Vue Router 라우트와 해시된 에셋을 확인하세요.

```sh
docker compose -f docker-compose.prod.yml up -d --build
curl -I http://localhost:8080/login
curl http://localhost:8080/
# HTML에서 /assets/... URL을 하나 복사해 curl -I로 확인하세요.
docker compose -f docker-compose.prod.yml down
```

`/login`의 HTML 응답은 `no-cache, must-revalidate`, 해시된 에셋은 1년짜리 `immutable` 캐시여야 합니다. 이 정적 파일 확인에는 백엔드가 필요 없습니다.

실제 배포 시에는 `VITE_API_BASE_URL`을 셸 또는 프로젝트 `.env`에 방문자 브라우저에서 접근 가능한 백엔드 기준 URL로 설정하세요(로컬 기본값은 `http://localhost:8000`). Vite가 이 값을 번들에 그대로 박아넣으므로, 값을 바꾸면 다시 빌드해야 합니다.
이 nginx 컨테이너는 정적 파일만 서빙하며 API 요청을 프록시하지 않습니다.
