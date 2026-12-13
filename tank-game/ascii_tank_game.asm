#make_COM#
ORG 100h

; Battle Tank - Tank Arena
; 8086 real-mode COM game for EMU8086. Gameplay uses VGA Mode 13h.
; Coordinates are pixels. Tanks are 12x12, bullets are 3x3.

JMP start

SCREEN_W       EQU 320
SCREEN_H       EQU 200
PLAY_TOP       EQU 32
PLAY_BOTTOM    EQU 188
PLAY_LEFT      EQU 8
PLAY_RIGHT     EQU 232
PLAYER_BULLET_RIGHT EQU 250
MAX_ENEMIES    EQU 4
MAX_BULLETS    EQU 16
TANK_SIZE      EQU 12

; Core state
playerX        DB 24
playerY        DB 96
playerDir      DB 3           ; 0 up, 1 down, 2 left, 3 right
playerHealth   DB 3
damageCooldown DB 0
damageAmount   DB 1
score          DW 0
highScore      DW 0
totalKills     DW 0
totalLevels    DW 0
totalSeconds   DW 0
totalShots     DW 0
totalHits      DW 0
level          DB 1
levelsCleared  DB 0
enemyCount     DB 2
enemiesLeft    DB 2
gameState      DB 0           ; 0 playing, 1 victory, 2 game over, 3 menu
gameMode       DB 0           ; 0 campaign, 1 survival
bossActive     DB 0
soundEnabled   DB 1
shotsFired     DW 0
shotsHit       DW 0
killCount      DB 0
pickupOn       DB 0
pickupType     DB 0           ; cycles through shield, speed, and piercing
pickupX        DB 0
pickupY        DB 0
powerTicks     DB 0
powerType      DB 0           ; 1 shield, 2 rapid, 3 piercing, 4 spread, 5 speed
weaponMode     DB 0           ; 0 standard, 1 spread, 2 piercing
dashCooldown   DB 0
damageFlash    DB 0
enemyHP        DB MAX_ENEMIES DUP(1)
enemyType      DB MAX_ENEMIES DUP(0) ; 0 scout, 1 heavy, 2 sniper, 3 tactical
enemyFireTimer DB MAX_ENEMIES DUP(0)
frameCounter   DB 0
aiClock        DB 0
fireClock      DB 0
lastTick       DW 0
secondTicks    DB 0
gameSeconds    DW 0
explosionX     DB 0
explosionY     DB 0
explosionTicks DB 0
explosionBoss  DB 0
bossShotPattern DB 0
spreadFirst    DB 0
spreadSecond   DB 0
spreadDirection DB 0
layoutIndex    DB 0
layoutGroup    DB 0

enemyX         DB MAX_ENEMIES DUP(0)
enemyY         DB MAX_ENEMIES DUP(0)
enemyDir       DB MAX_ENEMIES DUP(2)
enemyAlive     DB MAX_ENEMIES DUP(0)
bestFileName   DB 'BEST.DAT',0

playerBulletX  DB MAX_BULLETS DUP(0)
playerBulletY  DB MAX_BULLETS DUP(0)
playerBulletD  DB MAX_BULLETS DUP(0)
playerBulletOn DB MAX_BULLETS DUP(0)
playerBulletPierce DB MAX_BULLETS DUP(0)
enemyBulletX   DB MAX_BULLETS DUP(0)
enemyBulletY   DB MAX_BULLETS DUP(0)
enemyBulletD   DB MAX_BULLETS DUP(0)
enemyBulletOn  DB MAX_BULLETS DUP(0)
enemyBulletDamage DB MAX_BULLETS DUP(1)

; Four wall rectangles, of which the first LEVEL+1 are active.
wallX          DB 96, 168, 40, 208
wallY          DB 64, 120, 144, 48
wallW          DB 16, 80, 72, 16
wallH          DB 64, 16, 16, 72
wallHP         DB 4 DUP(3)
wallCount      DB 2

candidateX     DB 0
candidateY     DB 0
objectIndex    DB 0
rectX          DB 0
rectY          DB 0
rectW          DB 0
rectH          DB 0
rectHLeft      DB 0
rectColor      DB 0
rectIndex      DW 0
printRow       DB 0
printCol       DB 0
numberBuffer   DB 5 DUP(0)
digitCount     DB 0

titleText      DB 'BATTLE TANK - TANK ARENA$'
menu1          DB '1 - START GAME$'
menu2          DB '2 - INSTRUCTIONS$'
menu3          DB '3 - PLAYER STATISTICS$'
menu4          DB '4 - SURVIVAL MODE$'
menu5          DB '5 - SETTINGS$'
menu6          DB '6 - EXIT$'
menuHint       DB 'Select 1-6$'
settingsTitle  DB 'AUDIO SETTINGS$'
settingsOn     DB 'SOUND: ON$'
settingsOff    DB 'SOUND: OFF$'
settingsHint   DB 'S: TOGGLE SOUND; ENTER: RETURN$'
helpTitle      DB 'HOW TO PLAY$'
help1          DB 'ARROWS: MOVE AND AIM; X: DASH$'
help2          DB 'SPACE: FIRE; Q: MENU; P: PAUSE$'
help3          DB 'Pickups grant shield, speed shots, or piercing.$'
help4          DB 'Wall cover breaks after three bullet hits.$'
help5          DB 'Campaign has 3 levels; survival bosses every 5.$'
pressKey       DB 'Press any key to return.$'
scoreTitle     DB 'CAREER STATISTICS$'
statsKills     DB 'TANKS DESTROYED:$'
statsLevels    DB 'LEVELS CLEARED:$'
statsTime      DB 'TIME SURVIVED:$'
statsShots     DB 'SHOTS FIRED:$'
statsAccuracy  DB 'ACCURACY %:$'
pauseTitle     DB 'GAME PAUSED$'
pauseHint      DB 'P or ENTER: resume     M: menu$'
levelText      DB 'LEVEL$'
levelHint      DB 'Press any key to deploy.$'
overText       DB 'GAME OVER$'
victoryText    DB 'VICTORY! ARENA CLEARED$'
resultScore    DB 'FINAL SCORE: $'
resultBest     DB 'HIGH SCORE: $'
resultHint     DB 'R: restart     M: menu     Q: quit$'
hudHP          DB 'HP:$'
hudScore       DB 'SCORE:$'
hudBest        DB 'BEST:$'
hudLevel       DB 'LEVEL:$'
hudTime        DB 'TIME:$'
hudKeys        DB 'ARROWS MOVE SPACE FIRE X DASH C WEAPON$'
hudMode        DB 'SURVIVAL$'
hudCampaign    DB 'CAMPAIGN$'
hudShield      DB 'SHIELD$'
hudRapid       DB 'RAPID$'
hudPierce      DB 'PIERCE$'
hudSpread      DB 'SPREAD$'
hudSpeed       DB 'SPEED$'
hudWeaponStd   DB 'W:STD$'
hudWeaponSpr   DB 'W:SPREAD$'
hudWeaponPier  DB 'W:PIERCE$'
hudDashReady   DB 'D:READY$'
hudDashWait    DB 'D:WAIT$'
resultStats    DB 'LEVELS CLEARED:$'
resultAccuracy DB 'ACCURACY %:$'
resultHits     DB 'SHOTS:$'
resultTime     DB 'TIME SEC:$'
layoutAltX     DB 40, 208, 96, 168
layoutAltY     DB 144, 48, 64, 120
layoutAltW     DB 72, 16, 16, 80
layoutAltH     DB 16, 72, 64, 16
layoutBaseX    DB 96, 168, 40, 208
layoutBaseY    DB 64, 120, 144, 48
layoutBaseW    DB 16, 80, 72, 16
layoutBaseH    DB 64, 16, 16, 72
layoutCrossX   DB 88, 136, 48, 192
layoutCrossY   DB 48, 120, 136, 40
layoutCrossW   DB 16, 56, 16, 16
layoutCrossH   DB 40, 16, 24, 32
layoutLaneX    DB 64, 144, 104, 104
layoutLaneY    DB 80, 80, 48, 120
layoutLaneW    DB 40, 40, 16, 16
layoutLaneH    DB 16, 16, 32, 32
layoutPointerTable DW OFFSET layoutBaseX, OFFSET layoutBaseY
                 DW OFFSET layoutBaseW, OFFSET layoutBaseH
                 DW OFFSET layoutAltX, OFFSET layoutAltY
                 DW OFFSET layoutAltW, OFFSET layoutAltH
                 DW OFFSET layoutCrossX, OFFSET layoutCrossY
                 DW OFFSET layoutCrossW, OFFSET layoutCrossH
                 DW OFFSET layoutLaneX, OFFSET layoutLaneY
                 DW OFFSET layoutLaneW, OFFSET layoutLaneH
survivalText   DB 'SURVIVAL$'
bossText       DB 'BOSS TANK$'
bossPatternDir DB 0, 3, 1, 2

start:
    CLI
    MOV AX, CS
    MOV SS, AX
    MOV SP, 0FFFEh
    MOV DS, AX
    STI
    CLD
    CALL SetTextMode
    CALL LoadBestScore

menu_loop:
    CALL SetTextMode
    CALL ClearText
    MOV DH, 4
    MOV DL, 26
    MOV SI, OFFSET titleText
    CALL PrintText
    MOV DH, 9
    MOV DL, 33
    MOV SI, OFFSET menu1
    CALL PrintText
    MOV DH, 11
    MOV DL, 33
    MOV SI, OFFSET menu2
    CALL PrintText
    MOV DH, 13
    MOV DL, 33
    MOV SI, OFFSET menu3
    CALL PrintText
    MOV DH, 15
    MOV DL, 33
    MOV SI, OFFSET menu4
    CALL PrintText
    MOV DH, 17
    MOV DL, 33
    MOV SI, OFFSET menu5
    CALL PrintText
    MOV DH, 19
    MOV DL, 33
    MOV SI, OFFSET menu6
    CALL PrintText
    MOV DH, 21
    MOV DL, 35
    MOV SI, OFFSET menuHint
    CALL PrintText
    MOV AH, 00h
    INT 16h
    CMP AL, '1'
    JE menu_start_selected
    CMP AL, 13
    JE menu_start_selected
    CMP AL, '2'
    JE menu_help_selected
    CMP AL, '3'
    JE menu_scores_selected
    CMP AL, '4'
    JE menu_survival_selected
    CMP AL, '5'
    JE menu_settings_selected
    CMP AL, '6'
    JNE menu_invalid
    JMP ExitProgram
menu_invalid:
    JMP menu_loop
menu_start_selected:
    MOV BYTE PTR [gameMode], 0
    JMP menu_start
menu_help_selected:
    JMP menu_instructions
menu_scores_selected:
    JMP menu_scores
menu_survival_selected:
    MOV BYTE PTR [gameMode], 1
    JMP menu_start
menu_settings_selected:
    JMP menu_settings

menu_settings:
    CALL ClearText
    MOV DH, 6
    MOV DL, 33
    MOV SI, OFFSET settingsTitle
    CALL PrintText
settings_refresh:
    MOV DH, 11
    MOV DL, 33
    CMP BYTE PTR [soundEnabled], 1
    JNE settings_show_off
    MOV SI, OFFSET settingsOn
    JMP settings_show_value
settings_show_off:
    MOV SI, OFFSET settingsOff
settings_show_value:
    CALL PrintText
    MOV DH, 16
    MOV DL, 25
    MOV SI, OFFSET settingsHint
    CALL PrintText
    MOV AH, 00h
    INT 16h
    CMP AL, 's'
    JE settings_toggle
    CMP AL, 'S'
    JE settings_toggle
    CMP AL, 13
    JNE settings_check_escape
    JMP menu_loop
settings_check_escape:
    CMP AL, 27
    JNE settings_refresh
    JMP menu_loop
    JMP settings_refresh
settings_toggle:
    XOR BYTE PTR [soundEnabled], 1
    JMP settings_refresh

menu_instructions:
    CALL ClearText
    MOV DH, 5
    MOV DL, 34
    MOV SI, OFFSET helpTitle
    CALL PrintText
    MOV DH, 9
    MOV DL, 25
    MOV SI, OFFSET help1
    CALL PrintText
    MOV DH, 10
    MOV DL, 25
    MOV SI, OFFSET help2
    CALL PrintText
    MOV DH, 12
    MOV DL, 20
    MOV SI, OFFSET help3
    CALL PrintText
    MOV DH, 13
    MOV DL, 20
    MOV SI, OFFSET help4
    CALL PrintText
    MOV DH, 14
    MOV DL, 20
    MOV SI, OFFSET help5
    CALL PrintText
    MOV DH, 18
    MOV DL, 30
    MOV SI, OFFSET pressKey
    CALL PrintText
    MOV AH, 00h
    INT 16h
    JMP menu_loop

menu_scores:
    CALL ClearText
    MOV DH, 5
    MOV DL, 31
    MOV SI, OFFSET scoreTitle
    CALL PrintText
    MOV DH, 8
    MOV DL, 18
    MOV SI, OFFSET statsKills
    CALL PrintText
    MOV DH, 8
    MOV DL, 37
    MOV AX, [totalKills]
    CALL PrintNumberText
    MOV DH, 10
    MOV DL, 18
    MOV SI, OFFSET statsLevels
    CALL PrintText
    MOV DH, 10
    MOV DL, 37
    MOV AX, [totalLevels]
    CALL PrintNumberText
    MOV DH, 12
    MOV DL, 18
    MOV SI, OFFSET statsTime
    CALL PrintText
    MOV DH, 12
    MOV DL, 37
    MOV AX, [totalSeconds]
    CALL PrintNumberText
    MOV DH, 14
    MOV DL, 18
    MOV SI, OFFSET statsShots
    CALL PrintText
    MOV DH, 14
    MOV DL, 37
    MOV AX, [totalShots]
    CALL PrintNumberText
    MOV DH, 16
    MOV DL, 18
    MOV SI, OFFSET statsAccuracy
    CALL PrintText
    MOV DH, 16
    MOV DL, 37
    XOR AX, AX
    CMP WORD PTR [totalShots], 0
    JE menu_stats_accuracy_ready
    MOV AX, [totalHits]
    CMP AX, [totalShots]
    JBE menu_stats_accuracy_calculate
    MOV AX, 100
    JMP menu_stats_accuracy_ready
menu_stats_accuracy_calculate:
    MOV BX, 100
    MUL BX
    DIV WORD PTR [totalShots]
menu_stats_accuracy_ready:
    CALL PrintNumberText
    MOV DH, 18
    MOV DL, 18
    MOV SI, OFFSET resultBest
    CALL PrintText
    MOV DH, 18
    MOV DL, 32
    MOV AX, [highScore]
    CALL PrintNumberText
    MOV DH, 21
    MOV DL, 30
    MOV SI, OFFSET pressKey
    CALL PrintText
    MOV AH, 00h
    INT 16h
    JMP menu_loop

menu_start:
    MOV BYTE PTR [level], 1
    MOV BYTE PTR [levelsCleared], 0
    MOV WORD PTR [score], 0
    MOV BYTE PTR [playerHealth], 3
    MOV BYTE PTR [gameState], 0
    MOV WORD PTR [shotsFired], 0
    MOV WORD PTR [shotsHit], 0
    MOV BYTE PTR [killCount], 0
    MOV BYTE PTR [pickupType], 0
    MOV BYTE PTR [powerType], 0
    MOV BYTE PTR [powerTicks], 0
    MOV BYTE PTR [dashCooldown], 0
    MOV BYTE PTR [weaponMode], 0
    MOV WORD PTR [gameSeconds], 0
    MOV BYTE PTR [secondTicks], 0
    CALL LevelTransition
    CALL SetupLevel

game_loop:
    CALL ReadKeyNonBlocking
    CMP AL, 0
    JE game_check_tick
    CALL HandleGameKey
    CMP BYTE PTR [gameState], 3
    JNE game_not_menu
    CALL SaveBestScore
    JMP menu_loop
game_not_menu:
    CMP BYTE PTR [gameState], 0
    JE game_check_tick
    JMP game_result

game_check_tick:
    CALL GetTick
    CMP DX, [lastTick]
    JE game_loop
    MOV [lastTick], DX
    INC BYTE PTR [frameCounter]
    CALL UpdatePlayerBullets
    CALL UpdateEnemyBullets
    CALL AdvanceExplosion
    CALL UpdatePowerups
    CALL UpdatePickup
    CALL UpdateEnemyAI
    CALL UpdateGameClock
    CALL RenderGame
    CMP BYTE PTR [gameState], 0
    JE game_check_wave
    JMP game_result
game_check_wave:
    CMP BYTE PTR [enemiesLeft], 0
    JE game_wave_clear
    JMP game_loop
game_wave_clear:
    INC BYTE PTR [levelsCleared]
    INC WORD PTR [totalLevels]
    CMP BYTE PTR [gameMode], 1
    JE game_next_level
    CMP BYTE PTR [level], 3
    JE game_victory
game_next_level:
    INC BYTE PTR [level]
    CALL LevelTransition
    CALL SetupLevel
    JMP game_loop

game_victory:
    MOV BYTE PTR [gameState], 1
    JMP game_result

game_result:
    MOV AX, [score]
    CMP AX, [highScore]
    JBE result_save_best
    MOV [highScore], AX
result_save_best:
    CALL SaveBestScore

result_show:
    CALL ResultScreen
    CMP AL, 'R'
    JNE result_try_menu
    JMP menu_start
result_try_menu:
    CMP AL, 'M'
    JNE result_exit
    JMP menu_loop
result_exit:
    JMP ExitProgram

; ---------- Setup and game input ----------

SetupLevel PROC
    MOV BYTE PTR [gameState], 0
    CALL LoadArenaLayout
    MOV BYTE PTR [playerX], 24
    MOV BYTE PTR [playerY], 96
    MOV BYTE PTR [playerDir], 3
    MOV BYTE PTR [damageCooldown], 0
    MOV BYTE PTR [damageAmount], 1
    MOV AL, [level]
    INC AL
    CMP AL, 4
    JBE setup_wall_count_ready
    MOV AL, 4
setup_wall_count_ready:
    MOV [wallCount], AL
    XOR SI, SI
    MOV CX, 4
setup_wall_hp_loop:
    MOV BYTE PTR [wallHP+SI], 3
    INC SI
    LOOP setup_wall_hp_loop
    MOV AL, [level]
    INC AL
    CMP AL, MAX_ENEMIES
    JBE setup_enemy_count_ready
    MOV AL, MAX_ENEMIES
setup_enemy_count_ready:
    MOV [enemyCount], AL
    MOV [enemiesLeft], AL
    MOV BYTE PTR [aiClock], 0
    MOV BYTE PTR [fireClock], 0
    MOV BYTE PTR [explosionTicks], 0
    MOV BYTE PTR [pickupOn], 0

    XOR SI, SI
    MOV CX, MAX_ENEMIES
setup_enemy_loop:
    MOV BYTE PTR [enemyAlive+SI], 0
    MOV BYTE PTR [enemyDir+SI], 2
    MOV BYTE PTR [enemyHP+SI], 1
    MOV AX, SI
    ; Cycle scout, heavy, sniper, and tactical roles across each wave.
    MOV BL, 4
    DIV BL
    MOV AL, AH
    MOV [enemyType+SI], AL
    CMP AL, 1
    JNE setup_enemy_hp_ready
    MOV BYTE PTR [enemyHP+SI], 3
setup_enemy_hp_ready:
    MOV AL, 12
    CMP SI, 1
    JB setup_enemy_timer_ready
    ADD AL, 8
    CMP SI, 2
    JB setup_enemy_timer_ready
    ADD AL, 8
    CMP SI, 3
    JB setup_enemy_timer_ready
    ADD AL, 8
setup_enemy_timer_ready:
    MOV [enemyFireTimer+SI], AL
    INC SI
    LOOP setup_enemy_loop
    MOV BYTE PTR [enemyX], 232
    MOV BYTE PTR [enemyY], 48
    MOV BYTE PTR [enemyX+1], 232
    MOV BYTE PTR [enemyY+1], 152
    MOV BYTE PTR [enemyX+2], 232
    MOV BYTE PTR [enemyY+2], 96
    MOV BYTE PTR [enemyX+3], 152
    MOV BYTE PTR [enemyY+3], 48
    XOR SI, SI
    MOV AL, [enemyCount]
    XOR AH, AH
setup_alive_loop:
    CMP SI, AX
    JAE setup_alive_done
    MOV BYTE PTR [enemyAlive+SI], 1
    INC SI
    JMP setup_alive_loop
setup_alive_done:
    MOV BYTE PTR [bossActive], 0
    MOV BYTE PTR [bossShotPattern], 0
    CMP BYTE PTR [level], 3
    JAE setup_check_survival_boss
    JMP setup_bullets
setup_check_survival_boss:
    CMP BYTE PTR [gameMode], 1
    JNE setup_make_boss
    XOR AX, AX
    MOV AL, [level]
    MOV BL, 5
    DIV BL
    CMP AH, 0
    JNE setup_bullets
setup_make_boss:
    MOV BYTE PTR [bossActive], 1
    MOV BYTE PTR [enemyHP], 5
setup_bullets:
    XOR SI, SI
    MOV CX, MAX_BULLETS
setup_bullet_loop:
    MOV BYTE PTR [playerBulletOn+SI], 0
    MOV BYTE PTR [playerBulletPierce+SI], 0
    MOV BYTE PTR [enemyBulletOn+SI], 0
    INC SI
    LOOP setup_bullet_loop
    CALL SetGraphicsMode
    CALL GetTick
    MOV [lastTick], DX
    RET
SetupLevel ENDP

LoadArenaLayout PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH SI
    PUSH DI
    MOV AL, [level]
    DEC AL
    AND AL, 3
    MOV [layoutIndex], AL
    MOV BYTE PTR [layoutGroup], 0
    MOV DI, OFFSET wallX
    CALL GetArenaTable
    CALL CopyArenaTable
    INC BYTE PTR [layoutGroup]
    MOV DI, OFFSET wallY
    CALL GetArenaTable
    CALL CopyArenaTable
    INC BYTE PTR [layoutGroup]
    MOV DI, OFFSET wallW
    CALL GetArenaTable
    CALL CopyArenaTable
    INC BYTE PTR [layoutGroup]
    MOV DI, OFFSET wallH
    CALL GetArenaTable
    CALL CopyArenaTable
    POP DI
    POP SI
    POP CX
    POP BX
    POP AX
    RET
LoadArenaLayout ENDP

GetArenaTable PROC
    PUSH AX
    MOV AL, [layoutIndex]
    MOV BL, 8
    MUL BL
    MOV BX, AX
    MOV AL, [layoutGroup]
    XOR AH, AH
    SHL AX, 1
    ADD BX, AX
    MOV BX, [layoutPointerTable+BX]
    POP AX
    RET
GetArenaTable ENDP

CopyArenaTable PROC
    PUSH AX
    PUSH CX
    PUSH SI
    XOR SI, SI
    MOV CX, 4
copy_arena_table_loop:
    MOV AL, [BX+SI]
    MOV [DI], AL
    INC DI
    INC SI
    LOOP copy_arena_table_loop
    POP SI
    POP CX
    POP AX
    RET
CopyArenaTable ENDP

ReadKeyNonBlocking PROC
    PUSH BX
    MOV AL, 0
    MOV AH, 01h
    INT 16h
    JZ read_key_none
    MOV AH, 00h
    INT 16h
    MOV BL, AL
    MOV AL, AH
    CMP BL, ' '
    JE read_key_space
    CMP BL, 'p'
    JE read_key_pause
    CMP BL, 'P'
    JE read_key_pause
    CMP BL, 'q'
    JE read_key_menu
    CMP BL, 'Q'
    JE read_key_menu
    CMP BL, 'x'
    JE read_key_dash
    CMP BL, 'X'
    JE read_key_dash
    CMP BL, 'c'
    JE read_key_weapon
    CMP BL, 'C'
    JE read_key_weapon
    CMP BL, 27
    JE read_key_pause
    CMP AL, 48h
    JE read_key_up
    CMP AL, 50h
    JE read_key_down
    CMP AL, 4Bh
    JE read_key_left
    CMP AL, 4Dh
    JE read_key_right
    JMP read_key_none
read_key_up:
    MOV AL, 1
    JMP read_key_done
read_key_down:
    MOV AL, 2
    JMP read_key_done
read_key_left:
    MOV AL, 3
    JMP read_key_done
read_key_right:
    MOV AL, 4
    JMP read_key_done
read_key_space:
    MOV AL, 5
    JMP read_key_done
read_key_dash:
    MOV AL, 8
    JMP read_key_done
read_key_weapon:
    MOV AL, 9
    JMP read_key_done
read_key_pause:
    MOV AL, 6
    JMP read_key_done
read_key_menu:
    MOV AL, 7
    JMP read_key_done
read_key_none:
    XOR AL, AL
read_key_done:
    POP BX
    RET
ReadKeyNonBlocking ENDP

HandleGameKey PROC
    CMP AL, 1
    JNE game_key_check_down
    JMP key_move_up
game_key_check_down:
    CMP AL, 2
    JNE game_key_check_left
    JMP key_move_down
game_key_check_left:
    CMP AL, 3
    JNE game_key_check_right
    JMP key_move_left
game_key_check_right:
    CMP AL, 4
    JNE game_key_check_fire
    JMP key_move_right
game_key_check_fire:
    CMP AL, 5
    JNE game_key_check_pause
    JMP key_fire
game_key_check_pause:
    CMP AL, 6
    JNE game_key_check_menu
    JMP key_pause
game_key_check_menu:
    CMP AL, 7
    JNE game_key_check_dash
    JMP key_to_menu
game_key_check_dash:
    CMP AL, 8
    JNE game_key_check_weapon
    JMP key_dash
game_key_check_weapon:
    CMP AL, 9
    JNE game_key_done
    JMP key_weapon
game_key_done:
    RET
key_move_up:
    MOV BYTE PTR [playerDir], 0
    MOV AL, 0
    CALL MovePlayer
    RET
key_move_down:
    MOV BYTE PTR [playerDir], 1
    MOV AL, 1
    CALL MovePlayer
    RET
key_move_left:
    MOV BYTE PTR [playerDir], 2
    MOV AL, 2
    CALL MovePlayer
    RET
key_move_right:
    MOV BYTE PTR [playerDir], 3
    MOV AL, 3
    CALL MovePlayer
    RET
key_fire:
    CALL FirePlayerBullet
    RET
key_pause:
    CALL PauseScreen
    CMP AL, 'M'
    JNE key_pause_resume
    MOV BYTE PTR [gameState], 3
    RET
key_pause_resume:
    CALL SetGraphicsMode
    RET
key_to_menu:
    MOV BYTE PTR [gameState], 3
    RET
key_dash:
    CALL DashPlayer
    RET
key_weapon:
    INC BYTE PTR [weaponMode]
    CMP BYTE PTR [weaponMode], 3
    JB key_weapon_done
    MOV BYTE PTR [weaponMode], 0
key_weapon_done:
    RET
HandleGameKey ENDP

MovePlayer PROC
    MOV AL, [playerX]
    MOV [candidateX], AL
    MOV AL, [playerY]
    MOV [candidateY], AL
    MOV AL, [playerDir]
    CMP AL, 0
    JE player_try_up
    CMP AL, 1
    JE player_try_down
    CMP AL, 2
    JE player_try_left
    INC BYTE PTR [candidateX]
    INC BYTE PTR [candidateX]
    CMP BYTE PTR [powerType], 5
    JNE player_check_move
    ADD BYTE PTR [candidateX], 2
    JMP player_check_move
player_try_up:
    DEC BYTE PTR [candidateY]
    DEC BYTE PTR [candidateY]
    CMP BYTE PTR [powerType], 5
    JNE player_check_move
    SUB BYTE PTR [candidateY], 2
    JMP player_check_move
player_try_down:
    INC BYTE PTR [candidateY]
    INC BYTE PTR [candidateY]
    CMP BYTE PTR [powerType], 5
    JNE player_check_move
    ADD BYTE PTR [candidateY], 2
    JMP player_check_move
player_try_left:
    DEC BYTE PTR [candidateX]
    DEC BYTE PTR [candidateX]
    CMP BYTE PTR [powerType], 5
    JNE player_check_move
    SUB BYTE PTR [candidateX], 2
player_check_move:
    MOV AL, [candidateX]
    CMP AL, PLAY_LEFT
    JB player_move_done
    CMP AL, PLAY_RIGHT
    JA player_move_done
    MOV AL, [candidateY]
    CMP AL, PLAY_TOP
    JB player_move_done
    CMP AL, 176
    JA player_move_done
    CALL TankHitsWall
    CMP AL, 1
    JE player_move_done
    CALL TankHitsEnemy
    CMP AL, 1
    JE player_enemy_bump
    MOV AL, [candidateX]
    MOV [playerX], AL
    MOV AL, [candidateY]
    MOV [playerY], AL
player_move_done:
    RET
player_enemy_bump:
    MOV BYTE PTR [damageAmount], 1
    CALL DamagePlayer
    RET
MovePlayer ENDP

DashPlayer PROC
    CMP BYTE PTR [dashCooldown], 0
    JNE dash_done
    MOV AL, [playerX]
    MOV [candidateX], AL
    MOV AL, [playerY]
    MOV [candidateY], AL
    MOV AL, [playerDir]
    CMP AL, 0
    JE dash_up
    CMP AL, 1
    JE dash_down
    CMP AL, 2
    JE dash_left
    ADD BYTE PTR [candidateX], 10
    JMP dash_check
dash_up:
    SUB BYTE PTR [candidateY], 10
    JMP dash_check
dash_down:
    ADD BYTE PTR [candidateY], 10
    JMP dash_check
dash_left:
    SUB BYTE PTR [candidateX], 10
dash_check:
    MOV AL, [candidateX]
    CMP AL, PLAY_LEFT
    JB dash_done
    CMP AL, PLAY_RIGHT
    JA dash_done
    MOV AL, [candidateY]
    CMP AL, PLAY_TOP
    JB dash_done
    CMP AL, 176
    JA dash_done
    CALL TankHitsWall
    CMP AL, 1
    JE dash_done
    CALL TankHitsEnemy
    CMP AL, 1
    JE dash_done
    MOV AL, [candidateX]
    MOV [playerX], AL
    MOV AL, [candidateY]
    MOV [playerY], AL
    MOV BYTE PTR [dashCooldown], 45
    CALL UpdatePickup
dash_done:
    RET
DashPlayer ENDP

; ---------- Collision and combat ----------

TankHitsWall PROC
    PUSH BX
    PUSH CX
    PUSH SI
    XOR SI, SI
wall_tank_loop:
    XOR AX, AX
    MOV AL, [wallCount]
    CMP SI, AX
    JAE wall_tank_clear
    CMP BYTE PTR [wallHP+SI], 0
    JE wall_tank_next
    MOV AL, [candidateX]
    MOV BL, [wallX+SI]
    ADD BL, [wallW+SI]
    CMP AL, BL
    JAE wall_tank_next
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [wallX+SI]
    JBE wall_tank_next
    MOV AL, [candidateY]
    MOV BL, [wallY+SI]
    ADD BL, [wallH+SI]
    CMP AL, BL
    JAE wall_tank_next
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [wallY+SI]
    JBE wall_tank_next
    MOV AL, 1
    JMP wall_tank_done
wall_tank_next:
    INC SI
    JMP wall_tank_loop
wall_tank_clear:
    XOR AL, AL
wall_tank_done:
    POP SI
    POP CX
    POP BX
    RET
TankHitsWall ENDP

TankHitsEnemy PROC
    PUSH BX
    PUSH SI
    XOR SI, SI
tank_enemy_loop:
    CMP SI, MAX_ENEMIES
    JAE tank_enemy_clear
    CMP BYTE PTR [enemyAlive+SI], 1
    JNE tank_enemy_next
    MOV AL, [candidateX]
    MOV BL, [enemyX+SI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE tank_enemy_next
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [enemyX+SI]
    JBE tank_enemy_next
    MOV AL, [candidateY]
    MOV BL, [enemyY+SI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE tank_enemy_next
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [enemyY+SI]
    JBE tank_enemy_next
    MOV AL, 1
    JMP tank_enemy_done
tank_enemy_next:
    INC SI
    JMP tank_enemy_loop
tank_enemy_clear:
    XOR AL, AL
tank_enemy_done:
    POP SI
    POP BX
    RET
TankHitsEnemy ENDP

; Return AL=1 when the proposed position overlaps another live enemy.
; objectIndex identifies the enemy currently being moved.
EnemyHitsEnemy PROC
    PUSH BX
    PUSH DI
    XOR DI, DI
enemy_collision_loop:
    CMP DI, MAX_ENEMIES
    JAE enemy_collision_clear
    MOV AL, [objectIndex]
    XOR AH, AH
    CMP DI, AX
    JE enemy_collision_next
    CMP BYTE PTR [enemyAlive+DI], 1
    JNE enemy_collision_next
    MOV AL, [candidateX]
    MOV BL, [enemyX+DI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_collision_next
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [enemyX+DI]
    JBE enemy_collision_next
    MOV AL, [candidateY]
    MOV BL, [enemyY+DI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_collision_next
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [enemyY+DI]
    JBE enemy_collision_next
    MOV AL, 1
    JMP enemy_collision_done
enemy_collision_next:
    INC DI
    JMP enemy_collision_loop
enemy_collision_clear:
    XOR AL, AL
enemy_collision_done:
    POP DI
    POP BX
    RET
EnemyHitsEnemy ENDP

FirePlayerBullet PROC
    PUSH CX
    PUSH SI
    XOR SI, SI
    MOV CX, MAX_BULLETS
find_player_slot:
    CMP BYTE PTR [playerBulletOn+SI], 0
    JE player_slot_found
    INC SI
    LOOP find_player_slot
    JMP player_fire_done
player_slot_found:
    MOV AL, [playerX]
    ADD AL, 5
    MOV [playerBulletX+SI], AL
    MOV AL, [playerY]
    ADD AL, 5
    MOV [playerBulletY+SI], AL
    MOV AL, [playerDir]
    MOV [playerBulletD+SI], AL
    MOV BYTE PTR [playerBulletOn+SI], 1
    MOV AL, [powerType]
    CMP AL, 3
    JE player_shot_piercing
    CMP BYTE PTR [weaponMode], 2
    JNE player_shot_standard
player_shot_piercing:
    MOV BYTE PTR [playerBulletPierce+SI], 1
    JMP player_shot_spread_check
player_shot_standard:
    MOV BYTE PTR [playerBulletPierce+SI], 0
player_shot_spread_check:
    CMP BYTE PTR [powerType], 2
    JNE player_shot_spread_mode
    MOV AL, [playerDir]
    CALL SpawnSpreadBullet
player_shot_spread_mode:
    CMP BYTE PTR [powerType], 4
    JE player_shot_spread
    CMP BYTE PTR [weaponMode], 1
    JNE player_shot_count
player_shot_spread:
    CALL SpawnSpreadBullets
player_shot_count:
    INC WORD PTR [shotsFired]
    INC WORD PTR [totalShots]
    CALL PlayShootSound
player_fire_done:
    POP SI
    POP CX
    RET
FirePlayerBullet ENDP

SpawnSpreadBullets PROC
    PUSH AX
    PUSH CX
    PUSH SI
    MOV AL, [playerDir]
    CMP AL, 2
    JAE spread_horizontal
    MOV BYTE PTR [spreadFirst], 2
    MOV BYTE PTR [spreadSecond], 3
    JMP spread_spawn
spread_horizontal:
    MOV BYTE PTR [spreadFirst], 0
    MOV BYTE PTR [spreadSecond], 1
spread_spawn:
    MOV AL, [spreadFirst]
    CALL SpawnSpreadBullet
    MOV AL, [spreadSecond]
    CALL SpawnSpreadBullet
    POP SI
    POP CX
    POP AX
    RET
SpawnSpreadBullets ENDP

SpawnSpreadBullet PROC
    PUSH AX
    PUSH CX
    PUSH SI
    MOV [spreadDirection], AL
    XOR SI, SI
    MOV CX, MAX_BULLETS
spread_find_slot:
    CMP BYTE PTR [playerBulletOn+SI], 0
    JE spread_slot_found
    INC SI
    LOOP spread_find_slot
    JMP spread_bullet_done
spread_slot_found:
    MOV AL, [playerX]
    ADD AL, 5
    MOV [playerBulletX+SI], AL
    MOV AL, [playerY]
    ADD AL, 5
    MOV [playerBulletY+SI], AL
    MOV AL, [spreadDirection]
    MOV [playerBulletD+SI], AL
    MOV BYTE PTR [playerBulletOn+SI], 1
    MOV BYTE PTR [playerBulletPierce+SI], 0
    CMP BYTE PTR [powerType], 3
    JE spread_bullet_piercing
    CMP BYTE PTR [weaponMode], 2
    JNE spread_bullet_count
spread_bullet_piercing:
    MOV BYTE PTR [playerBulletPierce+SI], 1
spread_bullet_count:
    INC WORD PTR [shotsFired]
    INC WORD PTR [totalShots]
spread_bullet_done:
    POP SI
    POP CX
    POP AX
    RET
SpawnSpreadBullet ENDP

UpdatePlayerBullets PROC
    PUSH AX
    PUSH CX
    PUSH SI
    XOR SI, SI
    MOV CX, MAX_BULLETS
player_bullet_loop:
    CMP BYTE PTR [playerBulletOn+SI], 1
    JE player_bullet_active
    JMP player_bullet_next
player_bullet_active:
    MOV AL, [playerBulletD+SI]
    CMP AL, 0
    JE player_bullet_up
    CMP AL, 1
    JE player_bullet_down
    CMP AL, 2
    JE player_bullet_left
    CMP BYTE PTR [powerType], 2
    JNE player_bullet_normal_right
    ADD BYTE PTR [playerBulletX+SI], 8
    JMP player_bullet_test
player_bullet_normal_right:
    ADD BYTE PTR [playerBulletX+SI], 5
    JMP player_bullet_test
player_bullet_up:
    CMP BYTE PTR [powerType], 2
    JNE player_bullet_normal_up
    SUB BYTE PTR [playerBulletY+SI], 8
    JMP player_bullet_test
player_bullet_normal_up:
    SUB BYTE PTR [playerBulletY+SI], 5
    JMP player_bullet_test
player_bullet_down:
    CMP BYTE PTR [powerType], 2
    JNE player_bullet_normal_down
    ADD BYTE PTR [playerBulletY+SI], 8
    JMP player_bullet_test
player_bullet_normal_down:
    ADD BYTE PTR [playerBulletY+SI], 5
    JMP player_bullet_test
player_bullet_left:
    CMP BYTE PTR [powerType], 2
    JNE player_bullet_normal_left
    SUB BYTE PTR [playerBulletX+SI], 8
    JMP player_bullet_test
player_bullet_normal_left:
    SUB BYTE PTR [playerBulletX+SI], 5
player_bullet_test:
    MOV AL, [playerBulletX+SI]
    CMP AL, PLAY_LEFT
    JB player_bullet_kill
    CMP AL, PLAYER_BULLET_RIGHT
    JA player_bullet_kill
    MOV AL, [playerBulletY+SI]
    CMP AL, PLAY_TOP
    JB player_bullet_kill
    CMP AL, PLAY_BOTTOM
    JA player_bullet_kill
    MOV AL, [playerBulletX+SI]
    MOV [candidateX], AL
    MOV AL, [playerBulletY+SI]
    MOV [candidateY], AL
    CALL PointHitsWall
    CMP AL, 1
    JE player_bullet_kill
    CALL PlayerBulletHitsEnemy
    CMP AL, 1
    JNE player_bullet_next
    CMP BYTE PTR [playerBulletPierce+SI], 1
    JE player_bullet_next
    JMP player_bullet_kill
player_bullet_kill:
    MOV BYTE PTR [playerBulletOn+SI], 0
player_bullet_next:
    INC SI
    LOOP player_bullet_loop
    POP SI
    POP CX
    POP AX
    RET
UpdatePlayerBullets ENDP

PlayerBulletHitsEnemy PROC
    PUSH BX
    PUSH SI
    XOR SI, SI
player_hit_loop:
    CMP SI, MAX_ENEMIES
    JAE player_hit_miss
    CMP BYTE PTR [enemyAlive+SI], 1
    JNE player_hit_next
    MOV AL, [candidateX]
    CMP AL, [enemyX+SI]
    JB player_hit_next
    MOV BL, [enemyX+SI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE player_hit_next
    MOV AL, [candidateY]
    CMP AL, [enemyY+SI]
    JB player_hit_next
    MOV BL, [enemyY+SI]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE player_hit_next
    INC WORD PTR [shotsHit]
    INC WORD PTR [totalHits]
    CMP BYTE PTR [enemyHP+SI], 1
    JBE player_destroy_enemy
    DEC BYTE PTR [enemyHP+SI]
    ADD WORD PTR [score], 25
    MOV AL, [candidateX]
    MOV [explosionX], AL
    MOV AL, [candidateY]
    MOV [explosionY], AL
    MOV BYTE PTR [explosionBoss], 0
    MOV BYTE PTR [explosionTicks], 4
    CMP BYTE PTR [bossActive], 1
    JNE player_hit_effect_ready
    CMP SI, 0
    JNE player_hit_effect_ready
    MOV BYTE PTR [explosionBoss], 1
player_hit_effect_ready:
    MOV AL, 1
    JMP player_hit_done
player_destroy_enemy:
    MOV BYTE PTR [enemyAlive+SI], 0
    MOV AL, [candidateX]
    MOV [explosionX], AL
    MOV AL, [candidateY]
    MOV [explosionY], AL
    MOV BYTE PTR [explosionBoss], 0
    MOV BYTE PTR [explosionTicks], 5
    CMP BYTE PTR [bossActive], 1
    JNE player_destroy_effect_ready
    CMP SI, 0
    JNE player_destroy_effect_ready
    MOV BYTE PTR [explosionBoss], 1
    MOV BYTE PTR [explosionTicks], 10
player_destroy_effect_ready:
    DEC BYTE PTR [enemiesLeft]
    ADD WORD PTR [score], 100
    INC BYTE PTR [killCount]
    INC WORD PTR [totalKills]
    TEST BYTE PTR [killCount], 1
    JNZ player_no_pickup_drop
    MOV BYTE PTR [pickupOn], 1
    MOV AL, [candidateX]
    MOV [pickupX], AL
    MOV AL, [candidateY]
    MOV [pickupY], AL
    INC BYTE PTR [pickupType]
    CMP BYTE PTR [pickupType], 6
    JB player_no_pickup_drop
    MOV BYTE PTR [pickupType], 1
player_no_pickup_drop:
    MOV AX, [score]
    CMP AX, [highScore]
    JBE player_score_checked
    MOV [highScore], AX
player_score_checked:
    MOV AL, 1
    JMP player_hit_done
player_hit_next:
    INC SI
    JMP player_hit_loop
player_hit_miss:
    XOR AL, AL
player_hit_done:
    POP SI
    POP BX
    RET
PlayerBulletHitsEnemy ENDP

UpdateEnemyBullets PROC
    PUSH AX
    PUSH CX
    PUSH SI
    XOR SI, SI
    MOV CX, MAX_BULLETS
enemy_bullet_loop:
    CMP BYTE PTR [enemyBulletOn+SI], 1
    JE enemy_bullet_active
    JMP enemy_bullet_next
enemy_bullet_active:
    MOV AL, [enemyBulletD+SI]
    CMP AL, 0
    JE enemy_bullet_up
    CMP AL, 1
    JE enemy_bullet_down
    CMP AL, 2
    JE enemy_bullet_left
    ADD BYTE PTR [enemyBulletX+SI], 4
    JMP enemy_bullet_test
enemy_bullet_up:
    SUB BYTE PTR [enemyBulletY+SI], 4
    JMP enemy_bullet_test
enemy_bullet_down:
    ADD BYTE PTR [enemyBulletY+SI], 4
    JMP enemy_bullet_test
enemy_bullet_left:
    SUB BYTE PTR [enemyBulletX+SI], 4
enemy_bullet_test:
    MOV AL, [enemyBulletX+SI]
    CMP AL, PLAY_LEFT
    JAE enemy_bullet_x_low_ok
    JMP enemy_bullet_kill
enemy_bullet_x_low_ok:
    CMP AL, PLAYER_BULLET_RIGHT
    JBE enemy_bullet_x_high_ok
    JMP enemy_bullet_kill
enemy_bullet_x_high_ok:
    MOV AL, [enemyBulletY+SI]
    CMP AL, PLAY_TOP
    JAE enemy_bullet_y_low_ok
    JMP enemy_bullet_kill
enemy_bullet_y_low_ok:
    CMP AL, PLAY_BOTTOM
    JBE enemy_bullet_y_high_ok
    JMP enemy_bullet_kill
enemy_bullet_y_high_ok:
    MOV AL, [enemyBulletX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyBulletY+SI]
    MOV [candidateY], AL
    CALL PointHitsWall
    CMP AL, 1
    JE enemy_bullet_kill
    MOV AL, [candidateX]
    CMP AL, [playerX]
    JB enemy_bullet_next
    MOV AH, [playerX]
    ADD AH, TANK_SIZE
    CMP AL, AH
    JAE enemy_bullet_next
    MOV AL, [candidateY]
    CMP AL, [playerY]
    JB enemy_bullet_next
    MOV AH, [playerY]
    ADD AH, TANK_SIZE
    CMP AL, AH
    JAE enemy_bullet_next
    MOV AL, [enemyBulletDamage+SI]
    MOV [damageAmount], AL
    CALL DamagePlayer
    MOV BYTE PTR [damageAmount], 1
    JMP enemy_bullet_kill
enemy_bullet_kill:
    MOV BYTE PTR [enemyBulletOn+SI], 0
enemy_bullet_next:
    INC SI
    LOOP enemy_bullet_loop
    POP SI
    POP CX
    POP AX
    RET
UpdateEnemyBullets ENDP

PointHitsWall PROC
    PUSH BX
    PUSH SI
    XOR SI, SI
point_wall_loop:
    XOR AX, AX
    MOV AL, [wallCount]
    CMP SI, AX
    JAE point_wall_clear
    CMP BYTE PTR [wallHP+SI], 0
    JE point_wall_next
    MOV AL, [candidateX]
    CMP AL, [wallX+SI]
    JB point_wall_next
    MOV BL, [wallX+SI]
    ADD BL, [wallW+SI]
    CMP AL, BL
    JAE point_wall_next
    MOV AL, [candidateY]
    CMP AL, [wallY+SI]
    JB point_wall_next
    MOV BL, [wallY+SI]
    ADD BL, [wallH+SI]
    CMP AL, BL
    JAE point_wall_next
    MOV AL, [candidateX]
    MOV [explosionX], AL
    MOV AL, [candidateY]
    MOV [explosionY], AL
    MOV BYTE PTR [explosionTicks], 2
    MOV BYTE PTR [explosionBoss], 0
    DEC BYTE PTR [wallHP+SI]
    MOV AL, 1
    JMP point_wall_done
point_wall_next:
    INC SI
    JMP point_wall_loop
point_wall_clear:
    XOR AL, AL
point_wall_done:
    POP SI
    POP BX
    RET
PointHitsWall ENDP

DamagePlayer PROC
    CMP BYTE PTR [damageCooldown], 0
    JNE damage_done
    CMP BYTE PTR [powerType], 1
    JNE damage_check_health
    MOV BYTE PTR [powerType], 0
    MOV BYTE PTR [powerTicks], 0
    MOV BYTE PTR [damageFlash], 3
    MOV BYTE PTR [damageCooldown], 12
    CALL PlayDamageSound
    RET
damage_check_health:
    CMP BYTE PTR [playerHealth], 0
    JE damage_done
    MOV AL, [damageAmount]
    CMP BYTE PTR [playerHealth], AL
    JBE damage_lethal
    SUB BYTE PTR [playerHealth], AL
    MOV BYTE PTR [damageCooldown], 18
    MOV BYTE PTR [damageFlash], 4
    CALL PlayDamageSound
    JMP damage_done
damage_lethal:
    MOV BYTE PTR [playerHealth], 0
    MOV BYTE PTR [damageCooldown], 18
    MOV BYTE PTR [damageFlash], 4
    CALL PlayDamageSound
    MOV BYTE PTR [gameState], 2
damage_done:
    RET
DamagePlayer ENDP

; ---------- Enemy movement and attack ----------

UpdateEnemyAI PROC
    PUSH AX
    PUSH CX
    PUSH SI
    CMP BYTE PTR [damageCooldown], 0
    JE ai_no_cooldown
    DEC BYTE PTR [damageCooldown]
ai_no_cooldown:
    INC BYTE PTR [aiClock]
    MOV AL, 5
    CMP BYTE PTR [level], 4
    JB ai_move_interval_ready
    MOV AL, 4
    CMP BYTE PTR [level], 8
    JB ai_move_interval_ready
    MOV AL, 3
ai_move_interval_ready:
    CMP BYTE PTR [aiClock], AL
    JB ai_try_fire
    MOV BYTE PTR [aiClock], 0
    XOR SI, SI
ai_move_loop:
    CMP SI, MAX_ENEMIES
    JAE ai_try_fire
    CMP BYTE PTR [enemyAlive+SI], 1
    JNE ai_move_next
    CMP BYTE PTR [enemyType+SI], 1
    JNE ai_move_type_ready
    TEST BYTE PTR [frameCounter], 1
    JNZ ai_move_next
ai_move_type_ready:
    CMP BYTE PTR [enemyType+SI], 2
    JNE ai_move_role_ready
    TEST BYTE PTR [frameCounter], 1
    JNZ ai_move_next
ai_move_role_ready:
    MOV AX, SI
    MOV [objectIndex], AL
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB ai_right
    JA ai_left
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB ai_down
    MOV AL, 0
    JMP ai_move_call
ai_right:
    MOV AL, 3
    JMP ai_move_call
ai_left:
    MOV AL, 2
    JMP ai_move_call
ai_down:
    MOV AL, 1
ai_move_call:
    CALL MoveEnemy
ai_move_next:
    INC SI
    JMP ai_move_loop
ai_try_fire:
    XOR SI, SI
ai_fire_find:
    CMP SI, MAX_ENEMIES
    JAE ai_done
    CMP BYTE PTR [enemyAlive+SI], 1
    JNE ai_fire_next
    CMP BYTE PTR [enemyFireTimer+SI], 0
    JE ai_fire_now
    DEC BYTE PTR [enemyFireTimer+SI]
    JMP ai_fire_next
ai_fire_now:
    MOV AX, SI
    MOV [objectIndex], AL
    CALL FireEnemyBullet
    CMP BYTE PTR [bossActive], 1
    JNE ai_reload_role
    CMP SI, 0
    JNE ai_reload_role
    MOV BYTE PTR [enemyFireTimer+SI], 18
    JMP ai_fire_next
ai_reload_role:
    MOV AL, [enemyType+SI]
    CMP AL, 1
    JE ai_reload_heavy
    CMP AL, 2
    JE ai_reload_sniper
    CMP AL, 3
    JE ai_reload_tactical
    JMP ai_reload_scout
ai_reload_heavy:
    MOV AL, 48
    CMP BYTE PTR [level], 8
    JB ai_reload_heavy_ready
    SUB AL, 8
    CMP BYTE PTR [level], 16
    JB ai_reload_heavy_ready
    SUB AL, 8
ai_reload_heavy_ready:
    MOV [enemyFireTimer+SI], AL
    JMP ai_fire_next
ai_reload_sniper:
    MOV AL, 56
    CMP BYTE PTR [level], 8
    JB ai_reload_sniper_ready
    SUB AL, 8
    CMP BYTE PTR [level], 16
    JB ai_reload_sniper_ready
    SUB AL, 8
ai_reload_sniper_ready:
    MOV [enemyFireTimer+SI], AL
    JMP ai_fire_next
ai_reload_tactical:
    MOV AL, 22
    CMP BYTE PTR [level], 8
    JB ai_reload_tactical_ready
    SUB AL, 4
    CMP BYTE PTR [level], 16
    JB ai_reload_tactical_ready
    SUB AL, 4
ai_reload_tactical_ready:
    MOV [enemyFireTimer+SI], AL
    JMP ai_fire_next
ai_reload_scout:
    MOV AL, 32
    CMP BYTE PTR [level], 8
    JB ai_reload_scout_ready
    SUB AL, 8
    CMP BYTE PTR [level], 16
    JB ai_reload_scout_ready
    SUB AL, 8
ai_reload_scout_ready:
    MOV [enemyFireTimer+SI], AL
ai_fire_next:
    INC SI
    JMP ai_fire_find
ai_done:
    POP SI
    POP CX
    POP AX
    RET
UpdateEnemyAI ENDP

MoveEnemy PROC
    MOV AL, [enemyX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyY+SI]
    MOV [candidateY], AL
    ; Snipers retreat when both axes are already within firing range.
    CMP BYTE PTR [enemyType+SI], 2
    JNE enemy_tactical_route
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_sniper_x_gap_right
    SUB AL, [playerX]
    JMP enemy_sniper_x_gap_ready
enemy_sniper_x_gap_right:
    MOV AH, [playerX]
    SUB AH, AL
    MOV AL, AH
enemy_sniper_x_gap_ready:
    CMP AL, 48
    JAE enemy_sniper_chase
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB enemy_sniper_y_gap_down
    SUB AL, [playerY]
    JMP enemy_sniper_y_gap_ready
enemy_sniper_y_gap_down:
    MOV AH, [playerY]
    SUB AH, AL
    MOV AL, AH
enemy_sniper_y_gap_ready:
    CMP AL, 48
    JAE enemy_sniper_chase
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_move_left
    JA enemy_move_right
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB enemy_move_up
    JMP enemy_move_down
enemy_tactical_route:
    CMP BYTE PTR [enemyType+SI], 3
    JNE enemy_sniper_chase
    TEST BYTE PTR [frameCounter], 4
    JZ enemy_sniper_chase
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB enemy_move_down
    JA enemy_move_up
enemy_sniper_chase:
    ; Other roles advance on alternating axes to spread out their approaches.
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_move_right
    JA enemy_move_left
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB enemy_move_down
    JMP enemy_move_up
enemy_move_right:
    ADD BYTE PTR [candidateX], 2
    CMP BYTE PTR [enemyType+SI], 0
    JNE enemy_right_speed_ready
    ADD BYTE PTR [candidateX], 2
enemy_right_speed_ready:
    MOV BYTE PTR [enemyDir+SI], 3
    JMP enemy_candidate
enemy_move_left:
    SUB BYTE PTR [candidateX], 2
    CMP BYTE PTR [enemyType+SI], 0
    JNE enemy_left_speed_ready
    SUB BYTE PTR [candidateX], 2
enemy_left_speed_ready:
    MOV BYTE PTR [enemyDir+SI], 2
    JMP enemy_candidate
enemy_move_down:
    ADD BYTE PTR [candidateY], 2
    CMP BYTE PTR [enemyType+SI], 0
    JNE enemy_down_speed_ready
    ADD BYTE PTR [candidateY], 2
enemy_down_speed_ready:
    MOV BYTE PTR [enemyDir+SI], 1
    JMP enemy_vertical_check
enemy_move_up:
    SUB BYTE PTR [candidateY], 2
    CMP BYTE PTR [enemyType+SI], 0
    JNE enemy_up_speed_ready
    SUB BYTE PTR [candidateY], 2
enemy_up_speed_ready:
    MOV BYTE PTR [enemyDir+SI], 0
    JMP enemy_vertical_check
enemy_candidate:
    MOV AL, [candidateX]
    CMP AL, PLAY_LEFT
    JAE enemy_x_left_ok
    JMP enemy_try_vertical
enemy_x_left_ok:
    CMP AL, PLAY_RIGHT
    JBE enemy_x_right_ok
    JMP enemy_try_vertical
enemy_x_right_ok:
    MOV AL, [candidateY]
    CMP AL, PLAY_TOP
    JAE enemy_y_top_ok
    JMP enemy_try_vertical
enemy_y_top_ok:
    CMP AL, 176
    JBE enemy_y_bottom_ok
    JMP enemy_try_vertical
enemy_y_bottom_ok:
    CALL TankHitsWall
    CMP AL, 1
    JNE enemy_wall_clear
    JMP enemy_try_vertical
enemy_wall_clear:
    CALL EnemyHitsEnemy
    CMP AL, 1
    JE enemy_try_vertical
    MOV AL, [candidateX]
    MOV BL, [playerX]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_commit_check
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [playerX]
    JBE enemy_commit_check
    MOV AL, [candidateY]
    MOV BL, [playerY]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_commit_check
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [playerY]
    JBE enemy_commit_check
    CALL DamagePlayer
    JMP enemy_move_done
enemy_commit_check:
    MOV AL, [candidateX]
    MOV [enemyX+SI], AL
    MOV AL, [candidateY]
    MOV [enemyY+SI], AL
    JMP enemy_move_done
enemy_try_vertical:
    MOV AL, [enemyX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyY+SI]
    MOV [candidateY], AL
    CMP AL, [playerY]
    JB enemy_vertical_down
    JA enemy_vertical_up
    JMP enemy_move_done
enemy_vertical_down:
    ADD BYTE PTR [candidateY], 2
    MOV BYTE PTR [enemyDir+SI], 1
    JMP enemy_vertical_check
enemy_vertical_up:
    SUB BYTE PTR [candidateY], 2
    MOV BYTE PTR [enemyDir+SI], 0
enemy_vertical_check:
    MOV AL, [candidateY]
    CMP AL, PLAY_TOP
    JAE enemy_vertical_top_ok
    JMP enemy_vertical_route_blocked
enemy_vertical_top_ok:
    CMP AL, 176
    JBE enemy_vertical_bottom_ok
    JMP enemy_vertical_route_blocked
enemy_vertical_bottom_ok:
    CALL TankHitsWall
    CMP AL, 1
    JNE enemy_vertical_wall_clear
    JMP enemy_vertical_route_blocked
enemy_vertical_wall_clear:
    CALL EnemyHitsEnemy
    CMP AL, 1
    JE enemy_vertical_route_blocked
    MOV AL, [candidateX]
    MOV BL, [playerX]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_vertical_commit
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [playerX]
    JBE enemy_vertical_commit
    MOV AL, [candidateY]
    MOV BL, [playerY]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_vertical_commit
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [playerY]
    JBE enemy_vertical_commit
    CALL DamagePlayer
    JMP enemy_move_done
enemy_vertical_commit:
    MOV AL, [candidateY]
    MOV [enemyY+SI], AL
    JMP enemy_move_done
enemy_vertical_route_blocked:
    ; Try a short step away from the blocked route before giving up. This
    ; lets tanks get around walls even when they are already level with you.
    MOV AL, [enemyX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyY+SI]
    MOV [candidateY], AL
    CMP AL, [playerY]
    JB enemy_detour_up
    ADD BYTE PTR [candidateY], 2
    MOV BYTE PTR [enemyDir+SI], 1
    JMP enemy_detour_vertical_check
enemy_detour_up:
    SUB BYTE PTR [candidateY], 2
    MOV BYTE PTR [enemyDir+SI], 0
enemy_detour_vertical_check:
    MOV AL, [candidateY]
    CMP AL, PLAY_TOP
    JAE enemy_detour_vertical_top_ok
    JMP enemy_try_horizontal
enemy_detour_vertical_top_ok:
    CMP AL, 176
    JBE enemy_detour_vertical_bottom_ok
    JMP enemy_try_horizontal
enemy_detour_vertical_bottom_ok:
    CALL TankHitsWall
    CMP AL, 1
    JE enemy_try_horizontal
    CALL EnemyHitsEnemy
    CMP AL, 1
    JE enemy_try_horizontal
    MOV AL, [candidateY]
    MOV [enemyY+SI], AL
    JMP enemy_move_done
enemy_try_horizontal:
    ; If the direct vertical route is blocked, sidestep toward the player
    ; horizontally so enemies can route around arena walls and one another.
    MOV AL, [enemyX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyY+SI]
    MOV [candidateY], AL
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_detour_right
    JA enemy_detour_left
    JMP enemy_move_done
enemy_detour_right:
    ADD BYTE PTR [candidateX], 2
    MOV BYTE PTR [enemyDir+SI], 3
    JMP enemy_detour_check
enemy_detour_left:
    SUB BYTE PTR [candidateX], 2
    MOV BYTE PTR [enemyDir+SI], 2
enemy_detour_check:
    MOV AL, [candidateX]
    CMP AL, PLAY_LEFT
    JB enemy_reverse_detour
    CMP AL, PLAY_RIGHT
    JA enemy_reverse_detour
    CALL TankHitsWall
    CMP AL, 1
    JE enemy_reverse_detour
    CALL EnemyHitsEnemy
    CMP AL, 1
    JE enemy_reverse_detour
    MOV AL, [candidateX]
    MOV BL, [playerX]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_detour_commit
    MOV AL, [candidateX]
    ADD AL, TANK_SIZE
    CMP AL, [playerX]
    JBE enemy_detour_commit
    MOV AL, [candidateY]
    MOV BL, [playerY]
    ADD BL, TANK_SIZE
    CMP AL, BL
    JAE enemy_detour_commit
    MOV AL, [candidateY]
    ADD AL, TANK_SIZE
    CMP AL, [playerY]
    JBE enemy_detour_commit
    CALL DamagePlayer
    JMP enemy_move_done
enemy_detour_commit:
    MOV AL, [candidateX]
    MOV [enemyX+SI], AL
    JMP enemy_move_done
enemy_reverse_detour:
    ; Move a step away from the blocked horizontal route to get past a wall.
    MOV AL, [enemyX+SI]
    MOV [candidateX], AL
    MOV AL, [enemyY+SI]
    MOV [candidateY], AL
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_reverse_left
    ADD BYTE PTR [candidateX], 2
    MOV BYTE PTR [enemyDir+SI], 3
    JMP enemy_reverse_check
enemy_reverse_left:
    SUB BYTE PTR [candidateX], 2
    MOV BYTE PTR [enemyDir+SI], 2
enemy_reverse_check:
    MOV AL, [candidateX]
    CMP AL, PLAY_LEFT
    JB enemy_move_done
    CMP AL, PLAY_RIGHT
    JA enemy_move_done
    CALL TankHitsWall
    CMP AL, 1
    JE enemy_move_done
    CALL EnemyHitsEnemy
    CMP AL, 1
    JE enemy_move_done
    MOV AL, [candidateX]
    MOV [enemyX+SI], AL
enemy_move_done:
    ; Keep the barrel aimed at the player's current tank position after
    ; movement, including when the chosen movement axis differs from aim.
    MOV AL, [enemyX+SI]
    ADD AL, 5
    CMP AL, [playerX]
    JB enemy_face_horizontal
    MOV AH, [playerX]
    ADD AH, TANK_SIZE
    CMP AL, AH
    JBE enemy_face_vertical
enemy_face_horizontal:
    MOV AL, [enemyX+SI]
    CMP AL, [playerX]
    JB enemy_face_right
    MOV BYTE PTR [enemyDir+SI], 2
    RET
enemy_face_right:
    MOV BYTE PTR [enemyDir+SI], 3
    RET
enemy_face_vertical:
    MOV AL, [enemyY+SI]
    CMP AL, [playerY]
    JB enemy_face_down
    MOV BYTE PTR [enemyDir+SI], 0
    RET
enemy_face_down:
    MOV BYTE PTR [enemyDir+SI], 1
    RET
MoveEnemy ENDP

FireEnemyBullet PROC
    PUSH CX
    PUSH SI
    XOR SI, SI
    MOV CX, MAX_BULLETS
find_enemy_slot:
    CMP BYTE PTR [enemyBulletOn+SI], 0
    JE enemy_slot_found
    INC SI
    LOOP find_enemy_slot
    JMP enemy_fire_done
enemy_slot_found:
    ; Use firing enemy index rather than bullet-slot index.
    MOV AL, [objectIndex]
    XOR AH, AH
    MOV BX, AX
    MOV AL, [enemyX+BX]
    ADD AL, 5
    MOV [enemyBulletX+SI], AL
    MOV AL, [enemyY+BX]
    ADD AL, 5
    MOV [enemyBulletY+SI], AL
    MOV BYTE PTR [enemyBulletDamage+SI], 1
    CMP BYTE PTR [enemyType+BX], 1
    JE enemy_bullet_heavy_damage
    CMP BYTE PTR [bossActive], 1
    JNE enemy_aim_start
    CMP BYTE PTR [objectIndex], 0
    JNE enemy_aim_start
enemy_bullet_heavy_damage:
    MOV BYTE PTR [enemyBulletDamage+SI], 2
enemy_aim_start:
    CMP BYTE PTR [bossActive], 1
    JNE enemy_regular_aim
    CMP BYTE PTR [objectIndex], 0
    JNE enemy_regular_aim
    XOR AX, AX
    MOV AL, [bossShotPattern]
    MOV BX, AX
    MOV AL, [bossPatternDir+BX]
    MOV [enemyBulletD+SI], AL
    INC BYTE PTR [bossShotPattern]
    AND BYTE PTR [bossShotPattern], 3
    JMP enemy_aim_done
enemy_regular_aim:
    ; Aim at the player's tank. Prefer a vertical shot when the bullet lane
    ; already crosses the player; otherwise use the horizontal approach.
    MOV AL, [enemyX+BX]
    ADD AL, 5
    CMP AL, [playerX]
    JB enemy_aim_horizontal
    MOV AH, [playerX]
    ADD AH, TANK_SIZE
    CMP AL, AH
    JBE enemy_aim_vertical
enemy_aim_horizontal:
    MOV AL, [enemyX+BX]
    CMP AL, [playerX]
    JB enemy_aim_right
    MOV BYTE PTR [enemyBulletD+SI], 2
    JMP enemy_aim_done
enemy_aim_right:
    MOV BYTE PTR [enemyBulletD+SI], 3
    JMP enemy_aim_done
enemy_aim_vertical:
    MOV AL, [enemyY+BX]
    CMP AL, [playerY]
    JB enemy_aim_down
    MOV BYTE PTR [enemyBulletD+SI], 0
    JMP enemy_aim_done
enemy_aim_down:
    MOV BYTE PTR [enemyBulletD+SI], 1
enemy_aim_done:
    ; Point the tank barrel along the same direction as its aimed shot.
    MOV AL, [objectIndex]
    XOR AH, AH
    MOV BX, AX
    MOV AL, [enemyBulletD+SI]
    MOV [enemyDir+BX], AL
    MOV BYTE PTR [enemyBulletOn+SI], 1
enemy_fire_done:
    POP SI
    POP CX
    RET
FireEnemyBullet ENDP

UpdateGameClock PROC
    INC BYTE PTR [secondTicks]
    CMP BYTE PTR [secondTicks], 18
    JB clock_done
    MOV BYTE PTR [secondTicks], 0
    INC WORD PTR [gameSeconds]
    INC WORD PTR [totalSeconds]
clock_done:
    RET
UpdateGameClock ENDP

UpdatePowerups PROC
    CMP BYTE PTR [powerTicks], 0
    JE power_tick_dash
    DEC BYTE PTR [powerTicks]
    JNE power_tick_dash
    MOV BYTE PTR [powerType], 0
power_tick_dash:
    CMP BYTE PTR [dashCooldown], 0
    JE power_tick_flash
    DEC BYTE PTR [dashCooldown]
power_tick_flash:
    CMP BYTE PTR [damageFlash], 0
    JE power_update_done
    DEC BYTE PTR [damageFlash]
power_update_done:
    RET
UpdatePowerups ENDP

UpdatePickup PROC
    CMP BYTE PTR [pickupOn], 1
    JNE pickup_update_done
    MOV AL, [pickupX]
    ADD AL, 8
    CMP AL, [playerX]
    JBE pickup_update_done
    MOV AL, [playerX]
    ADD AL, TANK_SIZE
    CMP AL, [pickupX]
    JBE pickup_update_done
    MOV AL, [pickupY]
    ADD AL, 8
    CMP AL, [playerY]
    JBE pickup_update_done
    MOV AL, [playerY]
    ADD AL, TANK_SIZE
    CMP AL, [pickupY]
    JBE pickup_update_done
    MOV AL, [pickupType]
    CMP AL, 4
    JE pickup_health
    DEC AL
    MOV [powerType], AL
    MOV BYTE PTR [powerTicks], 180
    MOV BYTE PTR [pickupOn], 0
    RET
pickup_health:
    CMP BYTE PTR [playerHealth], 3
    JAE pickup_health_used
    INC BYTE PTR [playerHealth]
pickup_health_used:
    MOV BYTE PTR [pickupOn], 0
pickup_update_done:
    RET
UpdatePickup ENDP

PlayDamageSound PROC
    CMP BYTE PTR [soundEnabled], 1
    JE damage_sound_enabled
    RET
damage_sound_enabled:
    PUSH AX
    PUSH CX
    PUSH DX
    MOV AL, 0B6h
    OUT 43h, AL
    MOV AX, 1193
    OUT 42h, AL
    MOV AL, AH
    OUT 42h, AL
    IN AL, 61h
    OR AL, 3
    OUT 61h, AL
    MOV AX, 8600h
    MOV CX, 0
    MOV DX, 45000
    INT 15h
    IN AL, 61h
    AND AL, 0FCh
    OUT 61h, AL
    POP DX
    POP CX
    POP AX
    RET
PlayDamageSound ENDP

PlayShootSound PROC
    CMP BYTE PTR [soundEnabled], 1
    JE shoot_sound_enabled
    RET
shoot_sound_enabled:
    PUSH AX
    PUSH CX
    PUSH DX
    MOV AL, 0B6h
    OUT 43h, AL
    MOV AX, 2386
    OUT 42h, AL
    MOV AL, AH
    OUT 42h, AL
    IN AL, 61h
    OR AL, 3
    OUT 61h, AL
    MOV AX, 8600h
    MOV CX, 0
    MOV DX, 5000
    INT 15h
    IN AL, 61h
    AND AL, 0FCh
    OUT 61h, AL
    POP DX
    POP CX
    POP AX
    RET
PlayShootSound ENDP

AdvanceExplosion PROC
    CMP BYTE PTR [explosionTicks], 0
    JE explosion_advance_done
    DEC BYTE PTR [explosionTicks]
explosion_advance_done:
    RET
AdvanceExplosion ENDP

; ---------- VGA rendering ----------

SetGraphicsMode PROC
    MOV AX, 0013h
    INT 10h
    RET
SetGraphicsMode ENDP

RenderGame PROC
    PUSH AX
    PUSH CX
    PUSH SI
    MOV BYTE PTR [rectX], 0
    MOV BYTE PTR [rectY], 0
    MOV BYTE PTR [rectW], 255
    MOV BYTE PTR [rectH], 200
    MOV BYTE PTR [rectColor], 1
    CALL DrawRect
    ; Fill rightmost 65 pixels as the first rect is byte-limited to 255.
    MOV BYTE PTR [rectX], 255
    MOV BYTE PTR [rectY], 0
    MOV BYTE PTR [rectW], 65
    MOV BYTE PTR [rectH], 200
    MOV BYTE PTR [rectColor], 1
    CALL DrawRect
    MOV BYTE PTR [rectX], 0
    MOV BYTE PTR [rectY], 0
    MOV BYTE PTR [rectW], 255
    MOV BYTE PTR [rectH], 30
    MOV BYTE PTR [rectColor], 8
    CALL DrawRect
    MOV BYTE PTR [rectX], 255
    MOV BYTE PTR [rectY], 0
    MOV BYTE PTR [rectW], 65
    MOV BYTE PTR [rectH], 30
    MOV BYTE PTR [rectColor], 8
    CALL DrawRect
    ; Arena floor and boundary.
    MOV BYTE PTR [rectX], 4
    MOV BYTE PTR [rectY], 30
    MOV BYTE PTR [rectW], 250
    MOV BYTE PTR [rectH], 166
    MOV BYTE PTR [rectColor], 2
    CALL DrawRect
    MOV BYTE PTR [rectX], 254
    MOV BYTE PTR [rectW], 62
    CALL DrawRect
    MOV BYTE PTR [rectX], 4
    MOV BYTE PTR [rectY], 30
    MOV BYTE PTR [rectW], 250
    MOV BYTE PTR [rectH], 2
    MOV BYTE PTR [rectColor], 7
    CALL DrawRect
    MOV BYTE PTR [rectX], 254
    MOV BYTE PTR [rectW], 62
    CALL DrawRect
    MOV BYTE PTR [rectY], 194
    MOV BYTE PTR [rectX], 4
    MOV BYTE PTR [rectW], 250
    CALL DrawRect
    MOV BYTE PTR [rectX], 254
    MOV BYTE PTR [rectW], 62
    CALL DrawRect
    MOV BYTE PTR [rectX], 4
    MOV BYTE PTR [rectY], 30
    MOV BYTE PTR [rectW], 2
    MOV BYTE PTR [rectH], 166
    CALL DrawRect
    MOV BYTE PTR [rectX], 254
    MOV BYTE PTR [rectY], 30
    CALL DrawRect
    ; Draw active obstacles.
    XOR SI, SI
render_wall_loop:
    XOR AX, AX
    MOV AL, [wallCount]
    CMP SI, AX
    JAE render_tanks
    CMP BYTE PTR [wallHP+SI], 0
    JE render_wall_next
    MOV AL, [wallX+SI]
    MOV [rectX], AL
    MOV AL, [wallY+SI]
    MOV [rectY], AL
    MOV AL, [wallW+SI]
    MOV [rectW], AL
    MOV AL, [wallH+SI]
    MOV [rectH], AL
    MOV BYTE PTR [rectColor], 6
    CALL DrawRect
render_wall_next:
    INC SI
    JMP render_wall_loop
render_tanks:
    MOV AL, [playerX]
    MOV [rectX], AL
    MOV AL, [playerY]
    MOV [rectY], AL
    MOV AL, [playerDir]
    MOV BL, 10
    CALL DrawTank
    XOR SI, SI
render_enemy_loop:
    CMP SI, MAX_ENEMIES
    JAE render_bullets
    CMP BYTE PTR [enemyAlive+SI], 1
    JNE render_enemy_next
    MOV AL, [enemyX+SI]
    MOV [rectX], AL
    MOV AL, [enemyY+SI]
    MOV [rectY], AL
    MOV AL, [enemyDir+SI]
    MOV BL, 10
    CMP BYTE PTR [enemyType+SI], 1
    JNE render_enemy_not_heavy
    MOV BL, 6
    JMP render_enemy_class_ready
render_enemy_not_heavy:
    CMP BYTE PTR [enemyType+SI], 2
    JNE render_enemy_not_sniper
    MOV BL, 11
    JMP render_enemy_class_ready
render_enemy_not_sniper:
    CMP BYTE PTR [enemyType+SI], 3
    JNE render_enemy_class_ready
    MOV BL, 13
render_enemy_class_ready:
    CMP BYTE PTR [bossActive], 1
    JNE render_enemy_draw
    CMP SI, 0
    JNE render_enemy_draw
    MOV BL, 13
render_enemy_draw:
    CALL DrawTank
    CMP BYTE PTR [enemyFireTimer+SI], 3
    JA render_enemy_health
    MOV AL, [enemyX+SI]
    ADD AL, 4
    MOV [rectX], AL
    MOV AL, [enemyY+SI]
    SUB AL, 4
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 4
    MOV BYTE PTR [rectH], 2
    MOV BYTE PTR [rectColor], 14
    CALL DrawRect
render_enemy_health:
    MOV AL, [enemyX+SI]
    MOV [rectX], AL
    MOV AL, [enemyY+SI]
    SUB AL, 3
    MOV [rectY], AL
    MOV AL, [enemyHP+SI]
    MOV BL, 4
    MUL BL
    MOV [rectW], AL
    MOV BYTE PTR [rectH], 2
    MOV BYTE PTR [rectColor], 10
    CMP BYTE PTR [bossActive], 1
    JNE render_enemy_health_draw
    CMP SI, 0
    JNE render_enemy_health_draw
    MOV BYTE PTR [rectColor], 4
render_enemy_health_draw:
    CALL DrawRect
render_enemy_next:
    INC SI
    JMP render_enemy_loop
render_bullets:
    XOR SI, SI
render_pbullet_loop:
    CMP SI, MAX_BULLETS
    JAE render_ebullets
    CMP BYTE PTR [playerBulletOn+SI], 1
    JNE render_pbullet_next
    MOV AL, [playerBulletX+SI]
    MOV [rectX], AL
    MOV AL, [playerBulletY+SI]
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 3
    MOV BYTE PTR [rectH], 3
    MOV BYTE PTR [rectColor], 14
    CALL DrawRect
render_pbullet_next:
    INC SI
    JMP render_pbullet_loop
render_ebullets:
    XOR SI, SI
render_ebullet_loop:
    CMP SI, MAX_BULLETS
    JAE render_hud
    CMP BYTE PTR [enemyBulletOn+SI], 1
    JNE render_ebullet_next
    MOV AL, [enemyBulletX+SI]
    MOV [rectX], AL
    MOV AL, [enemyBulletY+SI]
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 3
    MOV BYTE PTR [rectH], 3
    MOV BYTE PTR [rectColor], 12
    CALL DrawRect
render_ebullet_next:
    INC SI
    JMP render_ebullet_loop
render_hud:
    CMP BYTE PTR [pickupOn], 1
    JNE render_no_pickup
    MOV AL, [pickupX]
    MOV [rectX], AL
    MOV AL, [pickupY]
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 8
    MOV BYTE PTR [rectH], 8
    MOV AL, [pickupType]
    CMP AL, 1
    JNE render_pickup_rapid
    MOV BYTE PTR [rectColor], 10
    JMP render_pickup_draw
render_pickup_rapid:
    CMP AL, 2
    JNE render_pickup_pierce
    MOV BYTE PTR [rectColor], 14
    JMP render_pickup_draw
render_pickup_pierce:
    CMP AL, 3
    JNE render_pickup_health
    MOV BYTE PTR [rectColor], 11
    JMP render_pickup_draw
render_pickup_health:
    CMP AL, 4
    JNE render_pickup_spread
    MOV BYTE PTR [rectColor], 10
    JMP render_pickup_draw
render_pickup_spread:
    CMP AL, 5
    JNE render_pickup_speed
    MOV BYTE PTR [rectColor], 13
    JMP render_pickup_draw
render_pickup_speed:
    MOV BYTE PTR [rectColor], 9
render_pickup_draw:
    CALL DrawRect
render_no_pickup:
    CALL DrawExplosion
    CALL DrawHUD
    CMP BYTE PTR [damageFlash], 0
    JE render_done
    MOV BYTE PTR [rectX], 4
    MOV BYTE PTR [rectY], 30
    MOV BYTE PTR [rectW], 2
    MOV BYTE PTR [rectH], 166
    MOV BYTE PTR [rectColor], 12
    CALL DrawRect
    MOV BYTE PTR [rectX], 252
    CALL DrawRect
render_done:
    POP SI
    POP CX
    POP AX
    RET
RenderGame ENDP

DrawTank PROC
    ; IN: rectX/Y origin, AL direction, BL body color.
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    PUSH SI
    MOV [objectIndex], AL
    MOV [rectColor], BL
    MOV BYTE PTR [rectW], 12
    MOV BYTE PTR [rectH], 12
    CALL DrawRect
    MOV AL, [rectX]
    ADD AL, 3
    MOV [rectX], AL
    MOV AL, [rectY]
    ADD AL, 3
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 6
    MOV BYTE PTR [rectH], 6
    MOV BYTE PTR [rectColor], 14
    CALL DrawRect
    MOV AL, [objectIndex]
    MOV BYTE PTR [rectW], 3
    MOV BYTE PTR [rectH], 5
    MOV BYTE PTR [rectColor], 15
    CMP AL, 0
    JE tank_barrel_up
    CMP AL, 1
    JE tank_barrel_down
    CMP AL, 2
    JE tank_barrel_left
    MOV AL, [rectX]
    ADD AL, 11
    MOV [rectX], AL
    MOV AL, [rectY]
    ADD AL, 3
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 5
    MOV BYTE PTR [rectH], 3
    JMP tank_barrel_draw
tank_barrel_up:
    MOV AL, [rectX]
    ADD AL, 4
    MOV [rectX], AL
    MOV AL, [rectY]
    SUB AL, 4
    MOV [rectY], AL
    JMP tank_barrel_draw
tank_barrel_down:
    MOV AL, [rectX]
    ADD AL, 4
    MOV [rectX], AL
    MOV AL, [rectY]
    ADD AL, 11
    MOV [rectY], AL
    JMP tank_barrel_draw
tank_barrel_left:
    MOV AL, [rectX]
    SUB AL, 4
    MOV [rectX], AL
    MOV AL, [rectY]
    ADD AL, 3
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 5
    MOV BYTE PTR [rectH], 3
tank_barrel_draw:
    MOV BYTE PTR [rectColor], 15
    CALL DrawRect
    POP SI
    POP DX
    POP CX
    POP BX
    POP AX
    RET
DrawTank ENDP

DrawHUD PROC
    PUSH AX
    PUSH BX
    PUSH DX
    PUSH SI
    MOV DH, 0
    MOV DL, 1
    MOV SI, OFFSET hudHP
    CALL PrintVideoText
    MOV DH, 0
    MOV DL, 5
    MOV AL, [playerHealth]
    CALL PrintNumberVideo
    MOV DH, 0
    MOV DL, 9
    MOV SI, OFFSET hudScore
    CALL PrintVideoText
    MOV DH, 0
    MOV DL, 16
    MOV AX, [score]
    CALL PrintNumberVideo
    MOV DH, 1
    MOV DL, 1
    MOV SI, OFFSET hudBest
    CALL PrintVideoText
    MOV DH, 1
    MOV DL, 7
    MOV AX, [highScore]
    CALL PrintNumberVideo
    MOV DH, 1
    MOV DL, 17
    MOV SI, OFFSET hudLevel
    CALL PrintVideoText
    MOV DH, 1
    MOV DL, 23
    XOR AX, AX
    MOV AL, [level]
    CALL PrintNumberVideo
    MOV DH, 1
    MOV DL, 30
    MOV SI, OFFSET hudTime
    CALL PrintVideoText
    MOV DH, 1
    MOV DL, 35
    MOV AX, [gameSeconds]
    CALL PrintNumberVideo
    ; Green health cells complement the numeric HP readout.
    MOV AL, 10
    XOR SI, SI
hud_health_loop:
    XOR AX, AX
    MOV AL, [playerHealth]
    CMP SI, AX
    JAE hud_finish
    MOV AL, 184
    CMP SI, 0
    JE hud_health_x_ready
    ADD AL, 8
    CMP SI, 1
    JE hud_health_x_ready
    ADD AL, 8
hud_health_x_ready:
    MOV [rectX], AL
    MOV BYTE PTR [rectY], 4
    MOV BYTE PTR [rectW], 6
    MOV BYTE PTR [rectH], 8
    MOV BYTE PTR [rectColor], 10
    CALL DrawRect
    INC SI
    JMP hud_health_loop
hud_finish:
    MOV DH, 2
    MOV DL, 1
    MOV SI, OFFSET hudKeys
    CALL PrintVideoText
    MOV DH, 3
    MOV DL, 1
    CMP BYTE PTR [bossActive], 1
    JE hud_show_boss
    CMP BYTE PTR [gameMode], 1
    JE hud_show_survival
    MOV SI, OFFSET hudCampaign
    JMP hud_show_mode
hud_show_survival:
    MOV SI, OFFSET hudMode
    JMP hud_show_mode
hud_show_boss:
    MOV SI, OFFSET bossText
hud_show_mode:
    CALL PrintVideoText
    MOV DH, 3
    MOV DL, 15
    CMP BYTE PTR [weaponMode], 1
    JE hud_weapon_spread
    CMP BYTE PTR [weaponMode], 2
    JE hud_weapon_pierce
    MOV SI, OFFSET hudWeaponStd
    JMP hud_weapon_print
hud_weapon_spread:
    MOV SI, OFFSET hudWeaponSpr
    JMP hud_weapon_print
hud_weapon_pierce:
    MOV SI, OFFSET hudWeaponPier
hud_weapon_print:
    CALL PrintVideoText
    MOV DH, 3
    MOV DL, 24
    CMP BYTE PTR [powerType], 1
    JE hud_show_shield
    CMP BYTE PTR [powerType], 2
    JE hud_show_rapid
    CMP BYTE PTR [powerType], 3
    JE hud_show_pierce
    CMP BYTE PTR [powerType], 4
    JE hud_show_spread
    CMP BYTE PTR [powerType], 5
    JE hud_show_speed
    JMP hud_status_done
hud_show_shield:
    MOV SI, OFFSET hudShield
    CALL PrintVideoText
    JMP hud_status_done
hud_show_rapid:
    MOV SI, OFFSET hudRapid
    CALL PrintVideoText
    JMP hud_status_done
hud_show_pierce:
    MOV SI, OFFSET hudPierce
    CALL PrintVideoText
    JMP hud_status_done
hud_show_spread:
    MOV SI, OFFSET hudSpread
    CALL PrintVideoText
    JMP hud_status_done
hud_show_speed:
    MOV SI, OFFSET hudSpeed
    CALL PrintVideoText
hud_status_done:
    MOV DH, 3
    MOV DL, 32
    CMP BYTE PTR [dashCooldown], 0
    JNE hud_dash_wait
    MOV SI, OFFSET hudDashReady
    JMP hud_dash_print
hud_dash_wait:
    MOV SI, OFFSET hudDashWait
hud_dash_print:
    CALL PrintVideoText
    POP SI
    POP DX
    POP BX
    POP AX
    RET
DrawHUD ENDP

DrawExplosion PROC
    CMP BYTE PTR [explosionTicks], 0
    JE explosion_draw_done
    CMP BYTE PTR [explosionBoss], 1
    JNE explosion_normal
    MOV AL, [explosionX]
    SUB AL, 6
    MOV [rectX], AL
    MOV AL, [explosionY]
    SUB AL, 6
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 15
    MOV BYTE PTR [rectH], 15
    MOV BYTE PTR [rectColor], 13
    CALL DrawRect
    MOV AL, [explosionX]
    SUB AL, 3
    MOV [rectX], AL
    MOV AL, [explosionY]
    SUB AL, 3
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 9
    MOV BYTE PTR [rectH], 9
    MOV BYTE PTR [rectColor], 14
    CALL DrawRect
    JMP explosion_draw_core
explosion_normal:
    MOV AL, [explosionX]
    SUB AL, 2
    MOV [rectX], AL
    MOV AL, [explosionY]
    SUB AL, 2
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 7
    MOV BYTE PTR [rectH], 7
    MOV BYTE PTR [rectColor], 14
    CALL DrawRect
explosion_draw_core:
    MOV AL, [explosionX]
    MOV [rectX], AL
    MOV AL, [explosionY]
    MOV [rectY], AL
    MOV BYTE PTR [rectW], 3
    MOV BYTE PTR [rectH], 3
    MOV BYTE PTR [rectColor], 12
    CALL DrawRect
explosion_draw_done:
    RET
DrawExplosion ENDP

; Filled rectangle: rectX/Y/W/H and rectColor. Uses VGA A000:0000.
DrawRect PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    PUSH DI
    PUSH ES
    MOV AX, 0A000h
    MOV ES, AX
    XOR AX, AX
    MOV AL, [rectY]
    MOV BX, 320
    MUL BX
    XOR BX, BX
    MOV BL, [rectX]
    ADD AX, BX
    MOV [rectIndex], AX
    MOV AL, [rectH]
    MOV [rectHLeft], AL
rect_row_loop:
    CMP BYTE PTR [rectHLeft], 0
    JE rect_done
    MOV DI, [rectIndex]
    MOV AL, [rectColor]
    XOR CX, CX
    MOV CL, [rectW]
    REP STOSB
    ADD WORD PTR [rectIndex], 320
    DEC BYTE PTR [rectHLeft]
    JMP rect_row_loop
rect_done:
    POP ES
    POP DI
    POP DX
    POP CX
    POP BX
    POP AX
    RET
DrawRect ENDP

; ---------- Screens, BIOS text, and utilities ----------

LevelTransition PROC
    CALL SetTextMode
    CALL ClearText
    MOV DH, 9
    MOV DL, 36
    MOV SI, OFFSET levelText
    CALL PrintText
    MOV DH, 9
    MOV DL, 42
    XOR AX, AX
    MOV AL, [level]
    CALL PrintNumberText
    CMP BYTE PTR [gameMode], 1
    JNE level_check_campaign_boss
    XOR AX, AX
    MOV AL, [level]
    MOV BL, 5
    DIV BL
    CMP AH, 0
    JNE level_transition_hint
    JMP level_transition_boss
level_check_campaign_boss:
    CMP BYTE PTR [level], 3
    JB level_transition_hint
level_transition_boss:
    MOV DH, 11
    MOV DL, 35
    MOV SI, OFFSET bossText
    CALL PrintText
level_transition_hint:
    MOV DH, 13
    MOV DL, 29
    MOV SI, OFFSET levelHint
    CALL PrintText
    MOV AH, 00h
    INT 16h
    RET
LevelTransition ENDP

PauseScreen PROC
    CALL SetTextMode
    CALL ClearText
    MOV DH, 9
    MOV DL, 35
    MOV SI, OFFSET pauseTitle
    CALL PrintText
    MOV DH, 12
    MOV DL, 22
    MOV SI, OFFSET pauseHint
    CALL PrintText
pause_wait:
    MOV AH, 00h
    INT 16h
    CMP AL, 'm'
    JE pause_menu
    CMP AL, 'M'
    JE pause_menu
    CMP AL, 'p'
    JE pause_resume
    CMP AL, 'P'
    JE pause_resume
    CMP AL, 13
    JE pause_resume
    JMP pause_wait
pause_menu:
    MOV AL, 'M'
    RET
pause_resume:
    MOV AL, 'P'
    RET
PauseScreen ENDP

ResultScreen PROC
    CALL SetTextMode
    CALL ClearText
    CMP BYTE PTR [gameState], 1
    JNE result_game_over
    MOV DH, 6
    MOV DL, 29
    MOV SI, OFFSET victoryText
    CALL PrintText
    JMP result_numbers
result_game_over:
    MOV DH, 6
    MOV DL, 36
    MOV SI, OFFSET overText
    CALL PrintText
result_numbers:
    MOV DH, 10
    MOV DL, 30
    MOV SI, OFFSET resultScore
    CALL PrintText
    MOV DH, 10
    MOV DL, 44
    MOV AX, [score]
    CALL PrintNumberText
    MOV DH, 12
    MOV DL, 30
    MOV SI, OFFSET resultBest
    CALL PrintText
    MOV DH, 12
    MOV DL, 44
    MOV AX, [highScore]
    CALL PrintNumberText
    MOV DH, 14
    MOV DL, 30
    MOV SI, OFFSET resultStats
    CALL PrintText
    MOV DH, 14
    MOV DL, 46
    XOR AX, AX
    MOV AL, [levelsCleared]
    CALL PrintNumberText
    MOV DH, 15
    MOV DL, 30
    MOV SI, OFFSET resultHits
    CALL PrintText
    MOV DH, 15
    MOV DL, 38
    MOV AX, [shotsFired]
    CALL PrintNumberText
    MOV DH, 16
    MOV DL, 30
    MOV SI, OFFSET resultAccuracy
    CALL PrintText
    MOV DH, 16
    MOV DL, 43
    XOR AX, AX
    CMP WORD PTR [shotsFired], 0
    JE result_accuracy_ready
    MOV AX, [shotsHit]
    CMP AX, [shotsFired]
    JBE result_accuracy_calculate
    MOV AX, 100
    JMP result_accuracy_ready
result_accuracy_calculate:
    MOV BX, 100
    MUL BX
    DIV WORD PTR [shotsFired]
result_accuracy_ready:
    CALL PrintNumberText
    MOV DH, 17
    MOV DL, 30
    MOV SI, OFFSET resultTime
    CALL PrintText
    MOV DH, 17
    MOV DL, 41
    MOV AX, [gameSeconds]
    CALL PrintNumberText
    MOV DH, 20
    MOV DL, 21
    MOV SI, OFFSET resultHint
    CALL PrintText
result_wait:
    MOV AH, 00h
    INT 16h
    CMP AL, 'r'
    JE result_restart
    CMP AL, 'R'
    JE result_restart
    CMP AL, 'm'
    JE result_menu
    CMP AL, 'M'
    JE result_menu
    CMP AL, 'q'
    JE result_quit
    CMP AL, 'Q'
    JE result_quit
    JMP result_wait
result_restart:
    MOV AL, 'R'
    RET
result_menu:
    MOV AL, 'M'
    RET
result_quit:
    XOR AL, AL
    RET
ResultScreen ENDP

SetTextMode PROC
    PUSH AX
    MOV AX, 0003h
    INT 10h
    POP AX
    RET
SetTextMode ENDP

ClearText PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    MOV AX, 0600h
    MOV BH, 07h
    MOV CX, 0000h
    MOV DX, 184Fh
    INT 10h
    MOV AH, 02h
    MOV BH, 0
    MOV DX, 0000h
    INT 10h
    POP DX
    POP CX
    POP BX
    POP AX
    RET
ClearText ENDP

PrintText PROC
    PUSH AX
    PUSH BX
    PUSH DX
    MOV AH, 02h
    MOV BH, 0
    INT 10h
    MOV DX, SI
    MOV AH, 09h
    INT 21h
    POP DX
    POP BX
    POP AX
    RET
PrintText ENDP

PrintNumberText PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    PUSH SI
    MOV [printRow], DH
    MOV [printCol], DL
    MOV SI, OFFSET numberBuffer
    MOV BYTE PTR [digitCount], 0
    MOV BX, 10
number_text_divide:
    XOR DX, DX
    DIV BX
    ADD DL, '0'
    MOV [SI], DL
    INC SI
    INC BYTE PTR [digitCount]
    CMP AX, 0
    JNE number_text_divide
    MOV DH, [printRow]
    MOV DL, [printCol]
    MOV AH, 02h
    MOV BH, 0
    INT 10h
    XOR CX, CX
    MOV CL, [digitCount]
number_text_print:
    DEC SI
    MOV DL, [SI]
    MOV AH, 02h
    INT 21h
    LOOP number_text_print
    POP SI
    POP DX
    POP CX
    POP BX
    POP AX
    RET
PrintNumberText ENDP

PrintVideoText PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    PUSH SI
    MOV [printRow], DH
    MOV [printCol], DL
    MOV AH, 02h
    MOV BH, 0
    INT 10h
video_text_loop:
    LODSB
    CMP AL, '$'
    JE video_text_done
    MOV AH, 0Eh
    MOV BH, 0
    MOV BL, 15
    INT 10h
    JMP video_text_loop
video_text_done:
    POP SI
    POP DX
    POP CX
    POP BX
    POP AX
    RET
PrintVideoText ENDP

PrintNumberVideo PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    PUSH SI
    MOV [printRow], DH
    MOV [printCol], DL
    MOV SI, OFFSET numberBuffer
    MOV BYTE PTR [digitCount], 0
    MOV BX, 10
number_video_divide:
    XOR DX, DX
    DIV BX
    ADD DL, '0'
    MOV [SI], DL
    INC SI
    INC BYTE PTR [digitCount]
    CMP AX, 0
    JNE number_video_divide
    MOV DH, [printRow]
    MOV DL, [printCol]
    MOV AH, 02h
    MOV BH, 0
    INT 10h
    XOR CX, CX
    MOV CL, [digitCount]
number_video_print:
    DEC SI
    MOV AL, [SI]
    MOV AH, 0Eh
    MOV BH, 0
    MOV BL, 15
    INT 10h
    LOOP number_video_print
    POP SI
    POP DX
    POP CX
    POP BX
    POP AX
    RET
PrintNumberVideo ENDP

GetTick PROC
    PUSH AX
    MOV AH, 00h
    INT 1Ah
    ; BIOS returns current tick count in CX:DX.
    POP AX
    RET
GetTick ENDP

LoadBestScore PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    MOV DX, OFFSET bestFileName
    MOV AX, 3D00h
    INT 21h
    JC load_best_done
    MOV BX, AX
    MOV CX, 12
    MOV DX, OFFSET highScore
    MOV AH, 3Fh
    INT 21h
    MOV AH, 3Eh
    INT 21h
load_best_done:
    POP DX
    POP CX
    POP BX
    POP AX
    RET
LoadBestScore ENDP

SaveBestScore PROC
    PUSH AX
    PUSH BX
    PUSH CX
    PUSH DX
    MOV DX, OFFSET bestFileName
    XOR CX, CX
    MOV AH, 3Ch
    INT 21h
    JC save_best_done
    MOV BX, AX
    MOV CX, 12
    MOV DX, OFFSET highScore
    MOV AH, 40h
    INT 21h
    MOV AH, 3Eh
    INT 21h
save_best_done:
    POP DX
    POP CX
    POP BX
    POP AX
    RET
SaveBestScore ENDP

ExitProgram:
    CALL SetTextMode
    MOV AX, 4C00h
    INT 21h

END start
