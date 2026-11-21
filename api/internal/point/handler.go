package point

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	appweb "github.com/ZevixQuatol/whole-zone/api/internal/web"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(api *gin.RouterGroup, access *account.Handler) {
	points := api.Group("/points")
	points.GET("", h.search)
	points.GET("/:slug", h.detail)
	points.POST("", access.Auth(), access.CSRF(), h.create)
	points.POST("/merge-suggestions", access.Auth(), access.CSRF(), h.suggestMerge)
	api.GET("/users/:handle/points", h.userPoints)

	card := api.Group("/account/points")
	card.Use(access.Auth(), access.CSRF())
	card.GET("", h.myPoints)
	card.PUT("/:id", h.bind)
	card.DELETE("/:id", h.unbind)

	admin := api.Group("/admin")
	admin.Use(access.Auth(), access.CSRF(), access.Admin())
	admin.GET("/points", h.adminPoints)
	admin.POST("/points", h.createAdmin)
	admin.POST("/points/import", h.importPoints)
	admin.PATCH("/points/:id", h.update)
	admin.POST("/points/:id/aliases", h.addAlias)
	admin.DELETE("/points/:id/aliases/:aliasId", h.deleteAlias)
	admin.PUT("/points/:id/authority", h.setAuthority)
	admin.GET("/point-merges", h.mergeSuggestions)
	admin.POST("/point-merges/:id/approve", h.approveMerge)
	admin.POST("/point-merges/:id/reject", h.rejectMerge)
}

func (h *Handler) search(c *gin.Context) {
	items, err := h.service.Search(c.Request.Context(), c.Query("q"), Origin(c.Query("origin")), Authority(c.Query("authority")), StateActive, intQuery(c, "limit"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": pointResponses(items)})
}

func (h *Handler) adminPoints(c *gin.Context) {
	items, err := h.service.Search(c.Request.Context(), c.Query("q"), Origin(c.Query("origin")), Authority(c.Query("authority")), State(c.Query("state")), intQuery(c, "limit"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": pointResponses(items)})
}

func (h *Handler) detail(c *gin.Context) {
	item, err := h.service.Detail(c.Request.Context(), c.Param("slug"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, detailResponse{
		Point: pointResponseOf(item.Point), Aliases: aliasResponses(item.Aliases),
		Authorities: authorityResponses(item.Authorities),
	})
}

func (h *Handler) create(c *gin.Context) {
	var input CreateInput
	if !bind(c, &input) {
		return
	}
	item, err := h.service.Create(c.Request.Context(), account.Current(c).User, input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"point": pointResponseOf(item)})
}

type authorityRequest struct {
	Authority  Authority `json:"authority"`
	Org        string    `json:"org"`
	SourceName string    `json:"sourceName"`
	SourceURL  string    `json:"sourceUrl"`
	ExternalID string    `json:"externalId"`
	ValidFrom  string    `json:"validFrom"`
	ValidTo    string    `json:"validTo"`
	Reason     string    `json:"reason"`
}

type adminCreateRequest struct {
	Name        string           `json:"name"`
	Description string           `json:"description"`
	Aliases     []string         `json:"aliases"`
	Authority   authorityRequest `json:"authority"`
}

func (h *Handler) createAdmin(c *gin.Context) {
	var request adminCreateRequest
	if !bind(c, &request) {
		return
	}
	input, err := adminInput(request)
	if err != nil {
		h.fail(c, err)
		return
	}
	item, err := h.service.CreateAdmin(c.Request.Context(), account.Current(c).User, input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"point": pointResponseOf(item)})
}

func (h *Handler) importPoints(c *gin.Context) {
	var request struct {
		Items []adminCreateRequest `json:"items"`
	}
	if !bind(c, &request) {
		return
	}
	inputs := make([]AdminCreateInput, 0, len(request.Items))
	for _, item := range request.Items {
		input, err := adminInput(item)
		if err != nil {
			h.fail(c, err)
			return
		}
		inputs = append(inputs, input)
	}
	items, err := h.service.Import(c.Request.Context(), account.Current(c).User, inputs)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"items": pointResponses(items)})
}

func (h *Handler) update(c *gin.Context) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	var input UpdateInput
	if !bind(c, &input) {
		return
	}
	item, err := h.service.Update(c.Request.Context(), account.Current(c).User, id, input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"point": pointResponseOf(item)})
}

func (h *Handler) addAlias(c *gin.Context) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	var input struct {
		Alias string `json:"alias"`
	}
	if !bind(c, &input) {
		return
	}
	item, err := h.service.AddAlias(c.Request.Context(), account.Current(c).User, id, input.Alias)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"alias": aliasResponseOf(item)})
}

func (h *Handler) deleteAlias(c *gin.Context) {
	pointID, ok := pointID(c, "id")
	if !ok {
		return
	}
	aliasID, err := uuid.Parse(c.Param("aliasId"))
	if err != nil {
		appweb.Abort(c, http.StatusUnprocessableEntity, "INVALID_ID", "别名 ID 无效")
		return
	}
	if err := h.service.DeleteAlias(c.Request.Context(), account.Current(c).User, pointID, aliasID); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) setAuthority(c *gin.Context) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	var request authorityRequest
	if !bind(c, &request) {
		return
	}
	input, err := authorityInput(request)
	if err != nil {
		h.fail(c, err)
		return
	}
	if err := h.service.SetAuthority(c.Request.Context(), account.Current(c).User, id, input); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) myPoints(c *gin.Context) {
	items, err := h.service.MyPoints(c.Request.Context(), account.Current(c).User.ID)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": boundResponses(items)})
}

func (h *Handler) userPoints(c *gin.Context) {
	items, err := h.service.UserPoints(c.Request.Context(), c.Param("handle"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": boundResponses(items)})
}

func (h *Handler) bind(c *gin.Context) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	var input struct {
		Kind CardKind `json:"kind"`
	}
	if !bind(c, &input) {
		return
	}
	if err := h.service.Bind(c.Request.Context(), account.Current(c).User.ID, id, input.Kind); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) unbind(c *gin.Context) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	if err := h.service.Unbind(c.Request.Context(), account.Current(c).User.ID, id); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) suggestMerge(c *gin.Context) {
	var input struct {
		SourceID uuid.UUID `json:"sourceId"`
		TargetID uuid.UUID `json:"targetId"`
		Reason   string    `json:"reason"`
	}
	if !bind(c, &input) {
		return
	}
	if err := h.service.SuggestMerge(c.Request.Context(), account.Current(c).User.ID, input.SourceID, input.TargetID, input.Reason); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) mergeSuggestions(c *gin.Context) {
	items, err := h.service.MergeSuggestions(c.Request.Context(), account.Current(c).User, intQuery(c, "limit"))
	if err != nil {
		h.fail(c, err)
		return
	}
	responses := make([]mergeResponse, 0, len(items))
	for _, item := range items {
		responses = append(responses, mergeResponse{
			ID: item.ID, Source: pointResponseOf(item.Source), Target: pointResponseOf(item.Target),
			Reason: item.Reason, Status: item.Status, CreatedAt: item.CreatedAt,
		})
	}
	c.JSON(http.StatusOK, gin.H{"items": responses})
}

func (h *Handler) approveMerge(c *gin.Context) { h.resolveMerge(c, true) }
func (h *Handler) rejectMerge(c *gin.Context)  { h.resolveMerge(c, false) }

func (h *Handler) resolveMerge(c *gin.Context, approve bool) {
	id, ok := pointID(c, "id")
	if !ok {
		return
	}
	if err := h.service.ResolveMerge(c.Request.Context(), account.Current(c).User, id, approve); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func adminInput(request adminCreateRequest) (AdminCreateInput, error) {
	authority, err := authorityInput(request.Authority)
	return AdminCreateInput{
		CreateInput: CreateInput{Name: request.Name, Description: request.Description, Aliases: request.Aliases},
		Authority:   authority,
	}, err
}

func authorityInput(request authorityRequest) (AuthorityInput, error) {
	validFrom, err := optionalDate(request.ValidFrom)
	if err != nil {
		return AuthorityInput{}, invalid("有效开始日期格式必须为 YYYY-MM-DD")
	}
	validTo, err := optionalDate(request.ValidTo)
	if err != nil {
		return AuthorityInput{}, invalid("有效结束日期格式必须为 YYYY-MM-DD")
	}
	return AuthorityInput{
		Authority: request.Authority, Org: request.Org, SourceName: request.SourceName,
		SourceURL: request.SourceURL, ExternalID: request.ExternalID,
		ValidFrom: validFrom, ValidTo: validTo, Reason: request.Reason,
	}, nil
}

func optionalDate(value string) (*time.Time, error) {
	if strings.TrimSpace(value) == "" {
		return nil, nil
	}
	parsed, err := time.Parse("2006-01-02", value)
	return &parsed, err
}

func (h *Handler) fail(c *gin.Context, err error) {
	var validation ValidationError
	switch {
	case errors.Is(err, ErrNotFound):
		appweb.Abort(c, http.StatusNotFound, "POINT_NOT_FOUND", "寰点不存在或已停用")
	case errors.Is(err, ErrConflict):
		appweb.Abort(c, http.StatusConflict, "POINT_CONFLICT", "规范名称、别名或合并建议已经存在")
	case errors.Is(err, ErrForbidden):
		appweb.Abort(c, http.StatusForbidden, "FORBIDDEN", "无权执行此操作")
	case errors.Is(err, ErrLimit):
		appweb.Abort(c, http.StatusTooManyRequests, "POINT_CREATE_LIMIT", "今日创建寰点数量已达上限")
	case errors.Is(err, ErrInvalid):
		appweb.Abort(c, http.StatusUnprocessableEntity, "POINT_INVALID", "寰点状态不允许此操作")
	case errors.As(err, &validation):
		appweb.Abort(c, http.StatusUnprocessableEntity, "VALIDATION_FAILED", validation.Message)
	default:
		appweb.Abort(c, http.StatusInternalServerError, "INTERNAL_ERROR", "系统暂时无法处理寰点请求")
	}
}

func bind(c *gin.Context, target any) bool {
	if err := c.ShouldBindJSON(target); err != nil {
		appweb.Abort(c, http.StatusBadRequest, "INVALID_JSON", "请求格式错误")
		return false
	}
	return true
}

func pointID(c *gin.Context, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		appweb.Abort(c, http.StatusUnprocessableEntity, "INVALID_ID", "寰点 ID 无效")
		return uuid.Nil, false
	}
	return id, true
}

func intQuery(c *gin.Context, name string) int {
	value, _ := strconv.Atoi(c.Query(name))
	return value
}

type pointResponse struct {
	ID          uuid.UUID `json:"id"`
	Slug        string    `json:"slug"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Origin      Origin    `json:"origin"`
	Authority   Authority `json:"authority"`
	State       State     `json:"state"`
	BoundCount  int64     `json:"boundCount"`
	CreatedAt   time.Time `json:"createdAt"`
}

func pointResponseOf(item Point) pointResponse {
	return pointResponse{
		ID: item.ID, Slug: item.Slug, Name: item.Name, Description: item.Description,
		Origin: item.Origin, Authority: item.Authority, State: item.State,
		BoundCount: item.BoundCount, CreatedAt: item.CreatedAt,
	}
}

func pointResponses(items []Point) []pointResponse {
	responses := make([]pointResponse, 0, len(items))
	for _, item := range items {
		responses = append(responses, pointResponseOf(item))
	}
	return responses
}

type aliasResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
	Kind string    `json:"kind"`
}

func aliasResponseOf(item Alias) aliasResponse {
	return aliasResponse{ID: item.ID, Name: item.Name, Kind: item.Kind}
}

func aliasResponses(items []Alias) []aliasResponse {
	responses := make([]aliasResponse, 0, len(items))
	for _, item := range items {
		responses = append(responses, aliasResponseOf(item))
	}
	return responses
}

type authorityResponse struct {
	ID          uuid.UUID  `json:"id"`
	Authority   Authority  `json:"authority"`
	Org         string     `json:"org"`
	SourceName  string     `json:"sourceName"`
	SourceURL   string     `json:"sourceUrl"`
	ExternalID  string     `json:"externalId"`
	ValidFrom   *time.Time `json:"validFrom,omitempty"`
	ValidTo     *time.Time `json:"validTo,omitempty"`
	Status      string     `json:"status"`
	Reason      string     `json:"reason"`
	ConfirmedAt time.Time  `json:"confirmedAt"`
}

func authorityResponses(items []AuthorityRecord) []authorityResponse {
	responses := make([]authorityResponse, 0, len(items))
	for _, item := range items {
		responses = append(responses, authorityResponse{
			ID: item.ID, Authority: item.Authority, Org: item.Org, SourceName: item.SourceName,
			SourceURL: item.SourceURL, ExternalID: item.ExternalID, ValidFrom: item.ValidFrom,
			ValidTo: item.ValidTo, Status: item.Status, Reason: item.Reason, ConfirmedAt: item.ConfirmedAt,
		})
	}
	return responses
}

type detailResponse struct {
	Point       pointResponse       `json:"point"`
	Aliases     []aliasResponse     `json:"aliases"`
	Authorities []authorityResponse `json:"authorities"`
}

type boundResponse struct {
	Point  pointResponse  `json:"point"`
	Kind   CardKind       `json:"kind"`
	Weight weightResponse `json:"weight"`
	At     time.Time      `json:"boundAt"`
}

type weightResponse struct {
	Participation float64 `json:"participation"`
	Recognition   float64 `json:"recognition"`
	Composite     float64 `json:"composite"`
	State         string  `json:"state"`
}

func boundResponses(items []BoundPoint) []boundResponse {
	responses := make([]boundResponse, 0, len(items))
	for _, item := range items {
		responses = append(responses, boundResponse{
			Point: pointResponseOf(item.Point), Kind: item.Kind, At: item.At,
			Weight: weightResponse{State: "UNINITIALIZED"},
		})
	}
	return responses
}

type mergeResponse struct {
	ID        uuid.UUID     `json:"id"`
	Source    pointResponse `json:"source"`
	Target    pointResponse `json:"target"`
	Reason    string        `json:"reason"`
	Status    string        `json:"status"`
	CreatedAt time.Time     `json:"createdAt"`
}
